// Checks the real hand-written data of `data/`, then seeds a temporary database with it.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../client.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { applyMigrations } from '../testing/apply-migrations.js';
import { DATA_DIR, loadSeedData } from './load-seed-data.js';
import { isSeeded, seedDatabase } from './seed-database.js';

const dataDir = DATA_DIR;
const tempDir = mkdtempSync(join(tmpdir(), 'tandem-seed-'));
const clients: PrismaClient[] = [];

function emptyDatabase(name: string): PrismaClient {
  const file = join(tempDir, `${name}.db`);
  applyMigrations(file);
  const prisma = createPrismaClient(`file:${file}`);
  clients.push(prisma);
  return prisma;
}

/** A copy of `data/` with one file replaced, to check how an invalid file is reported. */
function dataWith(relativePath: string, content: string): string {
  const dir = mkdtempSync(join(tempDir, 'data-'));
  cpSync(dataDir, dir, { recursive: true });
  writeFileSync(join(dir, relativePath), content);
  return dir;
}

function readData(relativePath: string): unknown {
  return JSON.parse(readFileSync(join(dataDir, relativePath), 'utf8'));
}

afterAll(async () => {
  try {
    await Promise.all(clients.map((client) => client.$disconnect()));
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

describe('seed data', () => {
  it('validates every hand-written file of data/', () => {
    const data = loadSeedData(dataDir);

    expect({
      trainings: data.trainings.length,
      competencies: data.competencies.length,
      teachingMethods: data.teachingMethods.length,
      trainers: data.trainers.length,
      personas: data.personas.length,
    }).toEqual({
      trainings: 2,
      competencies: 20,
      teachingMethods: 5,
      trainers: 2,
      personas: 5,
    });
  });

  it('names the invalid file in the error', () => {
    const dir = dataWith('teaching-methods.json', JSON.stringify([{ code: 'LIVE_CODING' }]));

    expect(() => loadSeedData(dir)).toThrow(/teaching-methods\.json is invalid/);
  });

  it('removes the invisible characters of the teaching method cards, as the indexer does', () => {
    const methods = JSON.parse(readFileSync(join(dataDir, 'teaching-methods.json'), 'utf8')) as {
      name: string;
    }[];
    methods[0]!.name = `${methods[0]!.name}\u200B\u{E0041}`;
    const dir = dataWith('teaching-methods.json', JSON.stringify(methods));

    expect(loadSeedData(dir).teachingMethods).toEqual(loadSeedData(dataDir).teachingMethods);
  });

  it('names the file that is not valid JSON', () => {
    const dir = dataWith('trainings.json', '[{ "code": "DEV", ');

    expect(() => loadSeedData(dir)).toThrow(/trainings\.json is not valid JSON/);
  });

  it('refuses a trainer file that sets its own id', () => {
    const [trainer] = readData('trainers.json') as object[];
    const dir = dataWith(
      'trainers.json',
      JSON.stringify([{ ...trainer, trainerId: '9b2f6c1e-3a4d-4e5f-8a6b-7c8d9e0f1a2b' }]),
    );

    expect(() => loadSeedData(dir)).toThrow(/sets its own trainerId/);
  });
});

describe('seedDatabase', () => {
  it('loads the data into an empty database', async () => {
    const prisma = emptyDatabase('seeded');
    const data = loadSeedData(dataDir);

    await seedDatabase(prisma, data);

    expect(await prisma.competency.count()).toBe(20);
    expect(await prisma.competencyPrerequisite.count()).toBeGreaterThan(0);
    expect(await prisma.teachingMethod.count()).toBe(5);
    expect(await prisma.trainer.findMany({ select: { id: true } })).toEqual(
      expect.arrayContaining(data.trainers.map((trainer) => ({ id: trainer.trainerId }))),
    );
    // Course materials belong to the indexer, not to the seed.
    expect(await prisma.courseMaterial.count()).toBe(0);
  });

  it('stores an excluded method without comfort level', async () => {
    const prisma = emptyDatabase('excluded');

    await seedDatabase(prisma, loadSeedData(dataDir));

    await expect(
      prisma.trainerMethod.findFirst({ where: { methodCode: 'ESCAPE_GAME', excluded: true } }),
    ).resolves.toMatchObject({ comfort: null, exclusionReason: 'TOO_COMPLEX_TO_SET_UP' });
  });

  it('saves nothing when an insert fails halfway (one transaction)', async () => {
    const prisma = emptyDatabase('rollback');
    const data = loadSeedData(dataDir);
    // The last trainer is inserted last: this unknown method fails on its foreign key.
    data.trainers[1]!.methodComfort[0]!.methodCode = 'UNKNOWN_METHOD';

    await expect(seedDatabase(prisma, data)).rejects.toMatchObject({ code: 'P2003' });
    expect(await prisma.training.count()).toBe(0);
    expect(await prisma.trainer.count()).toBe(0);
  });

  it('refuses a database that already has a trainer, even without any training', async () => {
    const prisma = emptyDatabase('trainer-only');
    await prisma.trainer.create({
      data: {
        displayName: 'Existant',
        maxTheoryBlockMin: 45,
        dayLengthMin: 420,
        breakEveryMin: 90,
      },
    });

    await expect(seedDatabase(prisma, loadSeedData(dataDir))).rejects.toThrow(/not empty/);
  });

  it('refuses a database that is not empty, and changes nothing', async () => {
    const prisma = emptyDatabase('twice');
    await seedDatabase(prisma, loadSeedData(dataDir));

    await expect(seedDatabase(prisma, loadSeedData(dataDir))).rejects.toThrow(/not empty/);
    expect(await prisma.trainer.count()).toBe(2);
  });
});

describe('isSeeded', () => {
  it('is false for an empty database', async () => {
    await expect(isSeeded(emptyDatabase('not-seeded'))).resolves.toBe(false);
  });

  it('is true once the data is loaded', async () => {
    const prisma = emptyDatabase('is-seeded');
    await seedDatabase(prisma, loadSeedData(dataDir));

    await expect(isSeeded(prisma)).resolves.toBe(true);
  });

  it('is true as soon as one table without a parent has a row', async () => {
    const prisma = emptyDatabase('training-only');
    await prisma.training.create({ data: loadSeedData(dataDir).trainings[0]! });

    await expect(isSeeded(prisma)).resolves.toBe(true);
  });
});
