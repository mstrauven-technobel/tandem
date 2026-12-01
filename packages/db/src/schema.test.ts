// Integration test: applies the real migrations to a temporary SQLite file, then uses Prisma.
// No network, no shared state: each run gets its own file, deleted at the end.
// The migrations are applied with Node's built-in SQLite (`node:sqlite`): typed by @types/node,
// it avoids adding @types/better-sqlite3 for a test helper.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  LowMediumHighSchema,
  MethodComfortLevelSchema,
  MethodExclusionReasonSchema,
} from '@tandem/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from './client.js';
import {
  MethodComfortLevel,
  MethodExclusionReason,
  Participation,
} from './generated/prisma/enums.js';
import type { PrismaClient } from './generated/prisma/client.js';

const migrationsDir = join(import.meta.dirname, '..', 'prisma', 'migrations');
const tempDir = mkdtempSync(join(tmpdir(), 'tandem-db-'));
const dbFile = join(tempDir, 'test.db');
let prisma: PrismaClient | undefined;

function applyMigrations(file: string): void {
  const db = new DatabaseSync(file);
  try {
    const migrations = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const migration of migrations) {
      db.exec(readFileSync(join(migrationsDir, migration, 'migration.sql'), 'utf8'));
    }
  } finally {
    db.close();
  }
}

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

    expect(trainer.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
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

describe('closed values', () => {
  it('lists exactly the values of the Zod schemas', () => {
    expect(Object.values(Participation)).toEqual(LowMediumHighSchema.options);
    expect(Object.values(MethodComfortLevel)).toEqual(MethodComfortLevelSchema.options);
    expect(Object.values(MethodExclusionReason)).toEqual(MethodExclusionReasonSchema.options);
  });
});
