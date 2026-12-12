// Integration test: applies the real migrations to a temporary SQLite file, then uses Prisma.
// No network, no shared state: each run gets its own file, deleted at the end.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ConfidentialitySchema,
  GenerationKindSchema,
  GenerationStatusSchema,
  LowMediumHighSchema,
  MaterialCompetencyKindSchema,
  MethodComfortLevelSchema,
  MethodExclusionReasonSchema,
} from '@tandem/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from './client.js';
import {
  Confidentiality,
  GenerationKind,
  GenerationStatus,
  MaterialCompetencyKind,
  MethodComfortLevel,
  MethodExclusionReason,
  Participation,
} from './generated/prisma/enums.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { applyMigrations } from './testing/apply-migrations.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const tempDir = mkdtempSync(join(tmpdir(), 'tandem-db-'));
const dbFile = join(tempDir, 'test.db');
let prisma: PrismaClient | undefined;

function db(): PrismaClient {
  if (!prisma) throw new Error('The database was not set up');
  return prisma;
}

const newTrainer = () => ({
  displayName: 'Formateur Démo',
  maxTheoryBlockMin: 45,
  dayLengthMin: 420,
  breakEveryMin: 90,
});

const newGroup = (trainerId: string) => ({
  trainingCode: 'DEV',
  trainerId,
  size: 12,
  participation: Participation.LOW,
  backgrounds: [{ sector: 'OTHER', count: 12 }],
  experience: [{ range: '3-5', count: 12 }],
  softSkills: [],
  sources: ['TRAINER'],
  endDate: new Date('2027-03-31T00:00:00Z'),
});

const allLevels = (level0: number) => ({
  competencyCode: 'DEV-LOOPS',
  level0,
  level1: 0,
  level2: 0,
  level3: 0,
  unknown: 0,
});

const newGeneration = (trainerId: string, cacheKey: string) => ({
  trainerId,
  kind: GenerationKind.LESSON_PLAN,
  cacheKey,
  settings: { maxTheoryBlockMin: 45 },
  content: { storyline: { context: 'Agence de voyage', hooks: [] }, days: [] },
  valid: true,
  attempts: 1,
  remainingErrors: [],
  reviewNotes: [],
});

/** Creates a generation, then approves it the way the trainer will (a second update). */
async function newApprovedGeneration(trainerId: string, cacheKey: string, groupId?: string) {
  const generation = await db().generation.create({
    data: {
      ...newGeneration(trainerId, cacheKey),
      ...(groupId && { groupId, groupProfileVersion: 1 }),
    },
  });
  return db().generation.update({
    where: { id: generation.id },
    data: { status: GenerationStatus.APPROVED, validatedAt: new Date() },
  });
}

// Prisma reports a trigger abort as P2003 ("foreign key"), but keeps SQLite's own message.
const approvedImmutableError = {
  meta: {
    driverAdapterError: {
      cause: {
        originalCode: 'SQLITE_CONSTRAINT_TRIGGER',
        originalMessage: 'approved generations are immutable',
      },
    },
  },
};

// Prisma reports a trigger abort as P2003 ("foreign key"), but keeps SQLite's own message.
const materialVersionImmutableError = {
  meta: {
    driverAdapterError: {
      cause: {
        originalCode: 'SQLITE_CONSTRAINT_TRIGGER',
        originalMessage: 'material versions are immutable: insert a new version',
      },
    },
  },
};

const newDocument = (fingerprint: string) => ({
  trainingCode: 'DEV',
  title: 'Documentation officielle',
  fingerprint,
  pageCount: 12,
  flaggedPages: [],
  owner: 'TECHNOBEL',
  confidentiality: Confidentiality.PUBLIC,
});

/** Creates a material with its first version and returns that version. */
async function newMaterial(id: string) {
  await db().courseMaterial.create({
    data: { id, trainingCode: 'DEV', title: 'Les boucles', module: 'Bases', currentVersion: 1 },
  });
  return db().materialVersion.create({
    data: { materialId: id, version: 1, templateVersion: '1.0', contentHash: 'test' },
  });
}

beforeAll(async () => {
  applyMigrations(dbFile);
  prisma = createPrismaClient(`file:${dbFile}`);
  await prisma.training.create({ data: { code: 'DEV', label: 'Développement' } });
  await prisma.competency.create({
    data: {
      code: 'DEV-LOOPS',
      trainingCode: 'DEV',
      label: 'Utiliser des boucles',
      levelDescriptions: ['Aucune', 'Lit', 'Écrit', 'Maîtrise'],
    },
  });
  await prisma.teachingMethod.createMany({
    data: [
      { code: 'ROLE_PLAY', name: 'Jeu de rôle' },
      { code: 'ESCAPE_GAME', name: 'Escape game' },
    ],
  });
});

afterAll(async () => {
  try {
    await prisma?.$disconnect();
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

describe('database schema', () => {
  it('generates the trainer id as a UUID', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });

    expect(trainer.id).toMatch(UUID_V4);
  });

  it('stores a group profile with its aggregated JSON columns and starts at version 1', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const group = await db().learnerGroup.create({
      data: { ...newGroup(trainer.id), levels: { create: [allLevels(12)] } },
      include: { levels: true },
    });

    expect(group.version).toBe(1);
    expect(group.backgrounds).toEqual([{ sector: 'OTHER', count: 12 }]);
    expect(group.levels).toHaveLength(1);
  });

  describe('foreign keys', () => {
    it('refuses a group pointing to an unknown trainer', async () => {
      await expect(
        db().learnerGroup.create({ data: newGroup(randomUUID()) }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('refuses a competency of an unknown training', async () => {
      await expect(
        db().competency.create({
          data: {
            code: 'SEC-CRYPTO',
            trainingCode: 'SEC',
            label: 'Chiffrement',
            levelDescriptions: ['a', 'b', 'c', 'd'],
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('refuses to delete a trainer who still has groups', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });
      await db().learnerGroup.create({ data: newGroup(trainer.id) });

      await expect(db().trainer.delete({ where: { id: trainer.id } })).rejects.toMatchObject({
        code: 'P2003',
      });
    });
  });

  describe('deletions', () => {
    it('deletes the competency levels of a group together with the group', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });
      const group = await db().learnerGroup.create({
        data: { ...newGroup(trainer.id), levels: { create: [allLevels(12)] } },
      });

      await db().learnerGroup.delete({ where: { id: group.id } });

      expect(await db().groupCompetencyLevel.count({ where: { groupId: group.id } })).toBe(0);
    });

    it("deletes a trainer's trainings and method choices together with the trainer", async () => {
      const trainer = await db().trainer.create({
        data: {
          ...newTrainer(),
          trainings: { create: [{ trainingCode: 'DEV' }] },
          methods: { create: [{ methodCode: 'ROLE_PLAY', comfort: 'TO_DISCOVER' }] },
        },
      });

      await db().trainer.delete({ where: { id: trainer.id } });

      expect(await db().trainerTraining.count({ where: { trainerId: trainer.id } })).toBe(0);
      expect(await db().trainerMethod.count({ where: { trainerId: trainer.id } })).toBe(0);
    });
  });

  describe('trainer method choices', () => {
    it('refuses the same method twice for a trainer (composite primary key)', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });
      const choice = {
        trainerId: trainer.id,
        methodCode: 'ROLE_PLAY',
        comfort: MethodComfortLevel.TO_DISCOVER,
      };
      await db().trainerMethod.create({ data: choice });

      await expect(db().trainerMethod.create({ data: choice })).rejects.toMatchObject({
        code: 'P2002',
      });
    });

    it('accepts an excluded method without comfort level, with a reason', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });

      await expect(
        db().trainerMethod.create({
          data: {
            trainerId: trainer.id,
            methodCode: 'ESCAPE_GAME',
            excluded: true,
            exclusionReason: MethodExclusionReason.TOO_LONG,
          },
        }),
      ).resolves.toMatchObject({ excluded: true, comfort: null });
    });

    it('refuses an excluded method that still has a comfort level (CHECK constraint)', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });

      await expect(
        db().trainerMethod.create({
          data: {
            trainerId: trainer.id,
            methodCode: 'ESCAPE_GAME',
            excluded: true,
            comfort: MethodComfortLevel.COMFORTABLE,
          },
        }),
      ).rejects.toThrow(/CHECK constraint failed/);
    });

    it('refuses a method that is neither excluded nor given a comfort level', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });

      await expect(
        db().trainerMethod.create({ data: { trainerId: trainer.id, methodCode: 'ROLE_PLAY' } }),
      ).rejects.toThrow(/CHECK constraint failed/);
    });

    it('refuses an exclusion reason on a method that is not excluded', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });

      await expect(
        db().trainerMethod.create({
          data: {
            trainerId: trainer.id,
            methodCode: 'ROLE_PLAY',
            comfort: MethodComfortLevel.COMFORTABLE,
            exclusionReason: MethodExclusionReason.OTHER,
          },
        }),
      ).rejects.toThrow(/CHECK constraint failed/);
    });

    it('refuses a value outside the closed list', async () => {
      const trainer = await db().trainer.create({ data: newTrainer() });

      await expect(
        db().trainerMethod.create({
          data: {
            trainerId: trainer.id,
            methodCode: 'ROLE_PLAY',
            comfort: 'EXPERT' as MethodComfortLevel,
          },
        }),
      ).rejects.toThrow();
    });
  });

  it('refuses to open a database file that does not exist', async () => {
    const missing = createPrismaClient(`file:${join(tempDir, 'missing.db')}`);

    await expect(missing.training.count()).rejects.toThrow();
  });
});

describe('course materials', () => {
  it('keeps the previous version when a new version of a material is added (CA7)', async () => {
    const first = await newMaterial('dev-loops');

    await db().materialVersion.create({
      data: { materialId: 'dev-loops', version: 2, templateVersion: '1.0', contentHash: 'test' },
    });

    const versions = await db().materialVersion.findMany({
      where: { materialId: 'dev-loops' },
      orderBy: { version: 'asc' },
    });
    expect(versions.map((v) => v.version)).toEqual([1, 2]);
    expect(versions[0]?.id).toBe(first.id);
  });

  it('refuses to record the same version of a material twice', async () => {
    await newMaterial('dev-functions');

    await expect(
      db().materialVersion.create({
        data: {
          materialId: 'dev-functions',
          version: 1,
          templateVersion: '1.0',
          contentHash: 'test',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuses to modify a material version (trigger)', async () => {
    const version = await newMaterial('dev-variables');

    await expect(
      db().materialVersion.update({ where: { id: version.id }, data: { templateVersion: '2.0' } }),
    ).rejects.toMatchObject(materialVersionImmutableError);
  });

  it('fills the missing content of a material version once, and never changes it after', async () => {
    const version = await newMaterial('dev-content-fill');

    await db().materialVersion.update({
      where: { id: version.id },
      data: { content: { id: 'dev-content-fill' } },
    });

    await expect(
      db().materialVersion.update({
        where: { id: version.id },
        data: { content: { id: 'dev-content-fill', title: 'Autre contenu' } },
      }),
    ).rejects.toMatchObject(materialVersionImmutableError);
    expect(
      (await db().materialVersion.findUniqueOrThrow({ where: { id: version.id } })).content,
    ).toEqual({ id: 'dev-content-fill' });
  });

  it('refuses to change another column while filling the content', async () => {
    const version = await newMaterial('dev-content-other');

    await expect(
      db().materialVersion.update({
        where: { id: version.id },
        data: { content: { id: 'dev-content-other' }, contentHash: 'other' },
      }),
    ).rejects.toMatchObject(materialVersionImmutableError);
  });

  it('refuses a version number below 1 (CHECK constraint)', async () => {
    await newMaterial('dev-scope');

    await expect(
      db().materialVersion.create({
        data: { materialId: 'dev-scope', version: 0, templateVersion: '1.0', contentHash: 'test' },
      }),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('refuses a current version below 1 (CHECK constraint)', async () => {
    await expect(
      db().courseMaterial.create({
        data: {
          id: 'dev-empty',
          trainingCode: 'DEV',
          title: 'Vide',
          module: 'Bases',
          currentVersion: 0,
        },
      }),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('refuses to rename a material that has versions (its slug is in the ChromaDB chunk ids)', async () => {
    await newMaterial('dev-recursion');

    await expect(
      db().courseMaterial.update({ where: { id: 'dev-recursion' }, data: { id: 'dev-recursive' } }),
    ).rejects.toThrow();
    expect(await db().materialVersion.count({ where: { materialId: 'dev-recursion' } })).toBe(1);
  });

  it('refuses a competency both taught and assumed by the same version', async () => {
    const version = await newMaterial('dev-arrays');
    const reference = { materialVersionId: version.id, competencyCode: 'DEV-LOOPS' };
    await db().materialCompetency.create({
      data: { ...reference, kind: MaterialCompetencyKind.TARGET },
    });

    await expect(
      db().materialCompetency.create({
        data: { ...reference, kind: MaterialCompetencyKind.PREREQUISITE },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('generations', () => {
  it('still cites the version it was built from after the material moves to a new one (CA9)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const first = await newMaterial('dev-conditions');
    const generation = await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'cites-versions'),
        materialSources: { create: [{ materialVersionId: first.id }] },
      },
    });

    await db().materialVersion.create({
      data: {
        materialId: 'dev-conditions',
        version: 2,
        templateVersion: '1.0',
        contentHash: 'test',
      },
    });
    await db().courseMaterial.update({
      where: { id: 'dev-conditions' },
      data: { currentVersion: 2 },
    });

    const stored = await db().generation.findUniqueOrThrow({
      where: { id: generation.id },
      include: {
        materialSources: { include: { materialVersion: { include: { material: true } } } },
      },
    });
    expect(stored.id).toMatch(UUID_V4);
    expect(
      stored.materialSources.map(({ materialVersion }) => ({
        materialId: materialVersion.materialId,
        citedVersion: materialVersion.version,
        currentVersion: materialVersion.material.currentVersion,
      })),
    ).toEqual([{ materialId: 'dev-conditions', citedVersion: 1, currentVersion: 2 }]);
  });

  it('refuses to delete a material version that a generation cites', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const version = await newMaterial('dev-strings');
    await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'cited-version'),
        materialSources: { create: [{ materialVersionId: version.id }] },
      },
    });

    await expect(db().materialVersion.delete({ where: { id: version.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });

  it('refuses to delete a trainer who still has generations', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    await db().generation.create({ data: newGeneration(trainer.id, 'trainer-with-generation') });

    await expect(db().trainer.delete({ where: { id: trainer.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });

  it('keeps the generation without its group link or cache key when the group is purged', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const group = await db().learnerGroup.create({ data: newGroup(trainer.id) });
    const generation = await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'purged-group'),
        groupId: group.id,
        groupProfileVersion: 1,
      },
    });

    await db().learnerGroup.delete({ where: { id: group.id } });

    await expect(
      db().generation.findUnique({ where: { id: generation.id } }),
    ).resolves.toMatchObject({
      groupId: null,
      cacheKey: null,
      groupProfileVersion: 1,
    });
  });

  it('refuses a generation linked to a group without the profile version (CHECK constraint)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const group = await db().learnerGroup.create({ data: newGroup(trainer.id) });

    await expect(
      db().generation.create({
        data: { ...newGeneration(trainer.id, 'no-version'), groupId: group.id },
      }),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('refuses two generations with the same cache key for the same trainer', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    await db().generation.create({ data: newGeneration(trainer.id, 'same-key') });

    await expect(
      db().generation.create({ data: newGeneration(trainer.id, 'same-key') }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('accepts the same cache key for two trainers (the cache never crosses trainers)', async () => {
    const first = await db().trainer.create({ data: newTrainer() });
    const second = await db().trainer.create({ data: newTrainer() });
    await db().generation.create({ data: newGeneration(first.id, 'shared-key') });

    await expect(
      db().generation.create({ data: newGeneration(second.id, 'shared-key') }),
    ).resolves.toMatchObject({ trainerId: second.id });
  });

  it('deletes the sources of a generation together with it', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const version = await newMaterial('dev-objects');
    const generation = await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'deleted-generation'),
        materialSources: { create: [{ materialVersionId: version.id }] },
      },
    });

    await db().generation.delete({ where: { id: generation.id } });

    expect(
      await db().generationMaterialSource.count({ where: { generationId: generation.id } }),
    ).toBe(0);
  });

  it('starts pending validation, without a validation date', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });

    await expect(
      db().generation.create({ data: newGeneration(trainer.id, 'pending') }),
    ).resolves.toMatchObject({ status: GenerationStatus.PENDING_VALIDATION, validatedAt: null });
  });

  it('refuses a rejected generation that keeps its cache key (CHECK constraint)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const generation = await db().generation.create({
      data: newGeneration(trainer.id, 'rejected-with-key'),
    });

    await expect(
      db().generation.update({
        where: { id: generation.id },
        data: { status: GenerationStatus.REJECTED },
      }),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('lets the same inputs be generated again once the generation is rejected', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const generation = await db().generation.create({
      data: newGeneration(trainer.id, 'rejected-key'),
    });

    await db().generation.update({
      where: { id: generation.id },
      data: { status: GenerationStatus.REJECTED, cacheKey: null },
    });

    await expect(
      db().generation.create({ data: newGeneration(trainer.id, 'rejected-key') }),
    ).resolves.toMatchObject({ cacheKey: 'rejected-key' });
  });

  it('refuses to modify the content of an approved generation (trigger)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const generation = await newApprovedGeneration(trainer.id, 'approved-content');

    await expect(
      db().generation.update({ where: { id: generation.id }, data: { content: { days: [] } } }),
    ).rejects.toMatchObject(approvedImmutableError);
  });

  it('refuses to reject an approved generation (trigger)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const generation = await newApprovedGeneration(trainer.id, 'approved-status');

    await expect(
      db().generation.update({
        where: { id: generation.id },
        data: { status: GenerationStatus.REJECTED, cacheKey: null },
      }),
    ).rejects.toMatchObject(approvedImmutableError);
  });

  it('still purges the group of an approved generation', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const group = await db().learnerGroup.create({ data: newGroup(trainer.id) });
    const generation = await newApprovedGeneration(trainer.id, 'approved-purged', group.id);

    await db().learnerGroup.delete({ where: { id: group.id } });

    await expect(
      db().generation.findUnique({ where: { id: generation.id } }),
    ).resolves.toMatchObject({
      status: GenerationStatus.APPROVED,
      groupId: null,
      cacheKey: null,
    });
  });

  it('still deletes an approved generation', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const generation = await newApprovedGeneration(trainer.id, 'approved-deleted');

    await db().generation.delete({ where: { id: generation.id } });

    expect(await db().generation.count({ where: { id: generation.id } })).toBe(0);
  });
});

describe('reference documents', () => {
  it('generates the document id as a UUID and starts active', async () => {
    const document = await db().referenceDocument.create({ data: newDocument('fp-new') });

    expect(document.id).toMatch(UUID_V4);
    expect(document.deletedAt).toBeNull();
  });

  it('refuses two documents with the same fingerprint (a file is indexed once)', async () => {
    await db().referenceDocument.create({ data: newDocument('fp-same') });

    await expect(
      db().referenceDocument.create({ data: newDocument('fp-same') }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('cites several pages of the same document in one generation', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const document = await db().referenceDocument.create({ data: newDocument('fp-pages') });

    const generation = await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'cites-pages'),
        documentSources: {
          create: [
            { referenceDocumentId: document.id, page: 3 },
            { referenceDocumentId: document.id, page: 7 },
          ],
        },
      },
      include: { documentSources: { orderBy: { page: 'asc' } } },
    });

    expect(generation.documentSources.map(({ page }) => page)).toEqual([3, 7]);
  });

  it('refuses to delete a document that a generation cites (it is withdrawn instead)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const document = await db().referenceDocument.create({ data: newDocument('fp-cited') });
    await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'cited-document'),
        documentSources: { create: [{ referenceDocumentId: document.id, page: 1 }] },
      },
    });

    await expect(
      db().referenceDocument.delete({ where: { id: document.id } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('refuses to change the id of a cited document (it is in the ChromaDB chunk ids)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const document = await db().referenceDocument.create({ data: newDocument('fp-renamed') });
    await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'renamed-document'),
        documentSources: { create: [{ referenceDocumentId: document.id, page: 1 }] },
      },
    });

    await expect(
      db().referenceDocument.update({ where: { id: document.id }, data: { id: randomUUID() } }),
    ).rejects.toThrow();
    expect(await db().referenceDocument.count({ where: { id: document.id } })).toBe(1);
  });

  it('keeps the source of a generation when its document is withdrawn', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const document = await db().referenceDocument.create({ data: newDocument('fp-withdrawn') });
    const generation = await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'withdrawn-document'),
        documentSources: { create: [{ referenceDocumentId: document.id, page: 2 }] },
      },
    });

    await db().referenceDocument.update({
      where: { id: document.id },
      data: { deletedAt: new Date() },
    });

    const stored = await db().generation.findUniqueOrThrow({
      where: { id: generation.id },
      include: { documentSources: { include: { referenceDocument: true } } },
    });
    expect(stored.documentSources).toHaveLength(1);
    expect(stored.documentSources[0]).toMatchObject({ page: 2, referenceDocumentId: document.id });
    expect(stored.documentSources[0]?.referenceDocument.deletedAt).toBeInstanceOf(Date);
  });

  it('deletes the document sources of a generation together with it', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const document = await db().referenceDocument.create({ data: newDocument('fp-deleted') });
    const generation = await db().generation.create({
      data: {
        ...newGeneration(trainer.id, 'deleted-with-documents'),
        documentSources: { create: [{ referenceDocumentId: document.id, page: 1 }] },
      },
    });

    await db().generation.delete({ where: { id: generation.id } });

    expect(
      await db().generationDocumentSource.count({ where: { generationId: generation.id } }),
    ).toBe(0);
    expect(await db().referenceDocument.count({ where: { id: document.id } })).toBe(1);
  });
});

describe('closed values', () => {
  it('lists exactly the values of the Zod schemas', () => {
    expect(Object.values(Participation)).toEqual(LowMediumHighSchema.options);
    expect(Object.values(MaterialCompetencyKind)).toEqual(MaterialCompetencyKindSchema.options);
    expect(Object.values(GenerationKind)).toEqual(GenerationKindSchema.options);
    expect(Object.values(GenerationStatus)).toEqual(GenerationStatusSchema.options);
    expect(Object.values(Confidentiality)).toEqual(ConfidentialitySchema.options);
    expect(Object.values(MethodComfortLevel)).toEqual(MethodComfortLevelSchema.options);
    expect(Object.values(MethodExclusionReason)).toEqual(MethodExclusionReasonSchema.options);
  });
});
