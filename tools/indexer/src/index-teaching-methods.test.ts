// A real SQLite database (temporary, migrated, methods seeded) and the fake VectorStore.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrismaClient, type PrismaClient } from '@tandem/db';
import { applyMigrations } from '@tandem/db/testing';
import { FakeVectorStore } from '@tandem/vector-store';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  indexTeachingMethods,
  type TeachingMethodIndexerDependencies,
} from './index-teaching-methods.js';
import { loadTeachingMethods, TEACHING_METHODS_FILE } from './load-data.js';

const tempDir = mkdtempSync(join(tmpdir(), 'tandem-methods-'));

/** One word, one token: enough to test the limit without the model. */
const countWords = (text: string): number => text.split(/\s+/).length;

const methods = loadTeachingMethods(TEACHING_METHODS_FILE);

let prisma: PrismaClient;
let vectorStore: FakeVectorStore;
let deps: TeachingMethodIndexerDependencies;

beforeAll(async () => {
  const file = join(tempDir, 'methods.db');
  applyMigrations(file);
  prisma = createPrismaClient(`file:${file}`);
  await prisma.teachingMethod.createMany({
    data: methods.map(({ code, name }) => ({ code, name })),
  });
});

beforeEach(() => {
  vectorStore = new FakeVectorStore();
  deps = { prisma, vectorStore, countPassageTokens: countWords };
});

afterAll(async () => {
  await prisma.$disconnect();
  rmSync(tempDir, { recursive: true, force: true });
});

describe('indexTeachingMethods', () => {
  it('indexes every card of the catalogue', async () => {
    await indexTeachingMethods(methods, deps);

    const results = await vectorStore.searchTeachingMethods('quiz', {}, 10);
    expect(results.map((result) => result.method.code).sort()).toEqual(
      methods.map((method) => method.code).sort(),
    );
  });

  it('refuses a card over the token limit, naming it, and writes nothing', async () => {
    const tooLong = { ...methods[0]!, principle: 'mot '.repeat(600) };

    await expect(indexTeachingMethods([tooLong, ...methods.slice(1)], deps)).rejects.toThrow(
      new RegExp(`Teaching method ${tooLong.code}: \\d+ tokens, over the 512`),
    );

    expect(await vectorStore.searchTeachingMethods('quiz', {}, 10)).toEqual([]);
  });

  it('refuses a card that was not cleaned (called without the loader), and writes nothing', async () => {
    const trapped = { ...methods[0]!, name: `${methods[0]!.name}\u200B` };

    await expect(indexTeachingMethods([trapped, ...methods.slice(1)], deps)).rejects.toThrow(
      /contains invisible characters, clean it first/,
    );

    expect(await vectorStore.searchTeachingMethods('quiz', {}, 10)).toEqual([]);
  });

  it('refuses an empty catalogue, which would wipe the index', async () => {
    await indexTeachingMethods(methods, deps);

    await expect(indexTeachingMethods([], deps)).rejects.toThrow(/catalogue is empty/);

    expect(await vectorStore.searchTeachingMethods('quiz', {}, 10)).toHaveLength(methods.length);
  });

  it('refuses a method unknown to the database, and writes nothing', async () => {
    const unknown = { ...methods[0]!, code: 'UNKNOWN_METHOD' };

    await expect(indexTeachingMethods([...methods, unknown], deps)).rejects.toThrow(
      /unknown to the database: UNKNOWN_METHOD \(seed it first/,
    );

    expect(await vectorStore.searchTeachingMethods('quiz', {}, 10)).toEqual([]);
  });
});

describe('loadTeachingMethods', () => {
  it('refuses an empty catalogue file', () => {
    const file = join(tempDir, 'empty.json');
    writeFileSync(file, '[]');

    expect(() => loadTeachingMethods(file)).toThrow(/empty\.json is invalid/);
  });

  it('refuses two cards sharing a code', () => {
    const file = join(tempDir, 'duplicates.json');
    writeFileSync(file, JSON.stringify([methods[0], methods[0]]));

    expect(() => loadTeachingMethods(file)).toThrow(/Duplicate teaching method codes/);
  });
});
