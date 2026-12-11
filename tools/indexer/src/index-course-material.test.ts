// A real SQLite database (temporary, migrated) and the fake VectorStore: no Docker, no model.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrismaClient, type PrismaClient } from '@tandem/db';
import { applyMigrations } from '@tandem/db/testing';
import { CourseMaterialSchema, type CourseMaterial } from '@tandem/schemas';
import { FakeVectorStore } from '@tandem/vector-store';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  contentHash,
  indexCourseMaterial,
  type CourseMaterialIndexerDependencies,
} from './index-course-material.js';

const tempDir = mkdtempSync(join(tmpdir(), 'tandem-indexer-'));
const clients: PrismaClient[] = [];

/** One word, one token: enough to test the limit without the model. */
const countWords = (text: string): number => text.split(/\s+/).length;

const levelDescriptions = ['Aucune notion', 'Débutant', 'Autonome', 'Expert'];

async function databaseWithTraining(name: string): Promise<PrismaClient> {
  const file = join(tempDir, `${name}.db`);
  applyMigrations(file);
  const prisma = createPrismaClient(`file:${file}`);
  clients.push(prisma);
  await prisma.training.create({ data: { code: 'DEV', label: 'Développeur' } });
  await prisma.competency.createMany({
    data: ['DEV-LOOPS', 'DEV-CONDITIONS'].map((code) => ({
      code,
      trainingCode: 'DEV',
      label: code,
      levelDescriptions,
    })),
  });
  return prisma;
}

const material = (version: number, content: string): CourseMaterial => ({
  id: 'dev-loops',
  title: 'Les boucles en JavaScript',
  trainingCode: 'DEV',
  module: 'Algorithmique',
  version,
  templateVersion: '1.0',
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  targetCompetencies: ['DEV-LOOPS'],
  prerequisiteCompetencies: ['DEV-CONDITIONS'],
  objectives: ['Écrire une boucle while qui se termine'],
  sections: [
    {
      id: 'concept-while-loop',
      kind: 'CONCEPT',
      title: 'La boucle while',
      notion: 'boucle while',
      content,
      competencyCodes: ['DEV-LOOPS'],
    },
  ],
});

const question = 'boucle while';

let prisma: PrismaClient;
let vectorStore: FakeVectorStore;
let deps: CourseMaterialIndexerDependencies;

beforeEach(async (context) => {
  prisma = await databaseWithTraining(context.task.id);
  vectorStore = new FakeVectorStore();
  deps = { prisma, vectorStore, countPassageTokens: countWords };
});

afterAll(async () => {
  try {
    await Promise.all(clients.map((client) => client.$disconnect()));
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

describe('indexCourseMaterial', () => {
  it('creates the material, its version and competencies, and indexes its sections', async () => {
    await expect(indexCourseMaterial(material(1, 'La boucle while.'), deps)).resolves.toBe(
      'CREATED',
    );

    const version = await prisma.materialVersion.findUniqueOrThrow({
      where: { materialId_version: { materialId: 'dev-loops', version: 1 } },
      include: { competencies: { orderBy: { competencyCode: 'asc' } } },
    });
    expect(version.competencies.map(({ competencyCode, kind }) => [competencyCode, kind])).toEqual([
      ['DEV-CONDITIONS', 'PREREQUISITE'],
      ['DEV-LOOPS', 'TARGET'],
    ]);
    // The whole material, in the canvas format, read back by the MCP server.
    expect(version.content).toEqual(material(1, 'La boucle while.'));
    const results = await vectorStore.searchSections(question, { trainingCode: 'DEV' }, 10);
    expect(results.map(({ sectionId, version }) => [sectionId, version])).toEqual([
      ['concept-while-loop', 1],
    ]);
  });

  it('finds only the current version after a modification (CA7)', async () => {
    await indexCourseMaterial(material(1, 'La boucle while, version 1.'), deps);

    await expect(
      indexCourseMaterial(material(2, 'La boucle while, version 2.'), deps),
    ).resolves.toBe('NEW_VERSION');

    const results = await vectorStore.searchSections(question, { trainingCode: 'DEV' }, 10);
    expect(results.map(({ version, content }) => [version, content])).toEqual([
      [2, 'La boucle while, version 2.'],
    ]);
    const stored = await prisma.courseMaterial.findUniqueOrThrow({
      where: { id: 'dev-loops' },
      include: { versions: { orderBy: { version: 'asc' } } },
    });
    expect(stored.currentVersion).toBe(2);
    // Versions are never overwritten: the plans that cite version 1 still find it.
    expect(stored.versions.map(({ version }) => version)).toEqual([1, 2]);
  });

  it('rebuilds the chunks of the current version without a new version', async () => {
    await indexCourseMaterial(material(1, 'La boucle while.'), deps);
    const emptyStore = new FakeVectorStore();

    await expect(
      indexCourseMaterial(material(1, 'La boucle while.'), { ...deps, vectorStore: emptyStore }),
    ).resolves.toBe('REINDEXED');

    expect(await prisma.materialVersion.count()).toBe(1);
    expect(await emptyStore.searchSections(question, { trainingCode: 'DEV' }, 10)).toHaveLength(1);
  });

  it('fills the material of a version indexed before it was stored, with the same content', async () => {
    const indexed = material(1, 'La boucle while.');
    // As the versions indexed before the content column: same fingerprint, no content.
    await prisma.courseMaterial.create({
      data: {
        id: 'dev-loops',
        trainingCode: 'DEV',
        title: indexed.title,
        module: indexed.module,
        currentVersion: 1,
        versions: {
          create: { version: 1, templateVersion: '1.0', contentHash: contentHash(indexed) },
        },
      },
    });

    await expect(indexCourseMaterial(indexed, deps)).resolves.toBe('REINDEXED');

    const version = await prisma.materialVersion.findFirstOrThrow();
    expect(version.content).toEqual(indexed);
  });

  it('refuses an older version and changes nothing', async () => {
    await indexCourseMaterial(material(2, 'La boucle while, version 2.'), deps);

    await expect(indexCourseMaterial(material(1, 'Ancienne version.'), deps)).rejects.toThrow(
      /version 1 is older than the current version 2/,
    );

    const results = await vectorStore.searchSections(question, { trainingCode: 'DEV' }, 10);
    expect(results.map(({ version }) => version)).toEqual([2]);
  });

  it('refuses to move a material to another training', async () => {
    await indexCourseMaterial(material(1, 'La boucle while.'), deps);
    await prisma.training.create({ data: { code: 'NET', label: 'Réseaux' } });

    await expect(
      indexCourseMaterial({ ...material(2, 'La boucle while.'), trainingCode: 'NET' }, deps),
    ).rejects.toThrow(/belongs to DEV, cannot move to NET/);

    expect(await prisma.materialVersion.count()).toBe(1);
    const results = await vectorStore.searchSections(question, { trainingCode: 'NET' }, 10);
    expect(results).toEqual([]);
  });

  it('refuses another content under an already indexed version, and changes nothing', async () => {
    await indexCourseMaterial(material(1, 'La boucle while.'), deps);

    await expect(indexCourseMaterial(material(1, 'Contenu modifié.'), deps)).rejects.toThrow(
      /version 1 is already indexed with another content\. Increase the version/,
    );

    const results = await vectorStore.searchSections(question, { trainingCode: 'DEV' }, 10);
    expect(results.map(({ content }) => content)).toEqual(['La boucle while.']);
  });

  it('refuses a competency unknown to the database before writing anything', async () => {
    const unknown = {
      ...material(1, 'La boucle while.'),
      prerequisiteCompetencies: ['DEV-UNKNOWN'],
    };

    await expect(indexCourseMaterial(unknown, deps)).rejects.toThrow(
      /dev-loops: unknown competencies DEV-UNKNOWN/,
    );

    expect(await prisma.courseMaterial.count()).toBe(0);
    expect(await vectorStore.searchSections(question, { trainingCode: 'DEV' }, 10)).toEqual([]);
  });

  it('refuses a training missing from the database (not seeded)', async () => {
    await expect(
      indexCourseMaterial({ ...material(1, 'La boucle while.'), trainingCode: 'NET' }, deps),
    ).rejects.toThrow(/unknown training NET \(seed the database first/);
  });

  it('refuses a material that was not cleaned (called without the loader), and writes nothing', async () => {
    await expect(indexCourseMaterial(material(1, 'La boucle\u200B while.'), deps)).rejects.toThrow(
      /dev-loops: contains invisible characters, clean it first/,
    );

    expect(await prisma.courseMaterial.count()).toBe(0);
    expect(await vectorStore.searchSections(question, { trainingCode: 'DEV' }, 10)).toEqual([]);
  });

  it('refuses a section over the token limit, naming it, and writes nothing', async () => {
    const tooLong = material(1, 'mot '.repeat(600));

    await expect(indexCourseMaterial(tooLong, deps)).rejects.toThrow(
      /dev-loops, section concept-while-loop: \d+ tokens, over the 512/,
    );

    expect(await prisma.courseMaterial.count()).toBe(0);
    expect(await vectorStore.searchSections('mot', { trainingCode: 'DEV' }, 10)).toEqual([]);
  });

  it('keeps the previous version when ChromaDB fails, so running again repairs it', async () => {
    await indexCourseMaterial(material(1, 'La boucle while, version 1.'), deps);
    const failingStore = Object.assign(new FakeVectorStore(), {
      indexSections: () => Promise.reject(new Error('ChromaDB is down')),
    });

    await expect(
      indexCourseMaterial(material(2, 'La boucle while, version 2.'), {
        ...deps,
        vectorStore: failingStore,
      }),
    ).rejects.toThrow('ChromaDB is down');

    const stored = await prisma.courseMaterial.findUniqueOrThrow({ where: { id: 'dev-loops' } });
    expect(stored.currentVersion).toBe(1);
    const results = await vectorStore.searchSections(question, { trainingCode: 'DEV' }, 10);
    expect(results.map(({ version }) => version)).toEqual([1]);
  });
});

describe('contentHash', () => {
  it('does not depend on the key order of the JSON file', () => {
    const { id, sections, ...rest } = material(1, 'La boucle while.');
    const reordered = CourseMaterialSchema.parse({ sections, ...rest, id });

    expect(contentHash(reordered)).toBe(
      contentHash(CourseMaterialSchema.parse(material(1, 'La boucle while.'))),
    );
  });

  it('changes with the content', () => {
    expect(contentHash(material(1, 'Un texte.'))).not.toBe(contentHash(material(1, 'Un autre.')));
  });
});
