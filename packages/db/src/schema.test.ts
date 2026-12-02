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
  GenerationKindSchema,
  LowMediumHighSchema,
  MaterialCompetencyKindSchema,
  MethodComfortLevelSchema,
  MethodExclusionReasonSchema,
} from '@tandem/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from './client.js';
import {
  GenerationKind,
  MaterialCompetencyKind,
  MethodComfortLevel,
  MethodExclusionReason,
  Participation,
} from './generated/prisma/enums.js';
import type { PrismaClient } from './generated/prisma/client.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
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

const newPlan = (trainerId: string, cacheKey: string) => ({
  trainerId,
  kind: GenerationKind.LESSON_PLAN,
  cacheKey,
  settings: { maxTheoryBlockMin: 45 },
  content: { storyline: { context: 'Agence de voyage', hooks: [] }, content: [] },
  valid: true,
  attempts: 1,
  remainingErrors: [],
});

/** Creates a material with its first version and returns that version. */
async function newMaterial(id: string) {
  await db().courseMaterial.create({
    data: { id, trainingCode: 'DEV', title: 'Les boucles', module: 'Bases', currentVersion: 1 },
  });
  return db().materialVersion.create({
    data: { materialId: id, version: 1, templateVersion: '1.0' },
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
      data: { materialId: 'dev-loops', version: 2, templateVersion: '1.0' },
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
        data: { materialId: 'dev-functions', version: 1, templateVersion: '1.0' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuses to modify a material version (trigger)', async () => {
    const version = await newMaterial('dev-variables');

    await expect(
      db().materialVersion.update({ where: { id: version.id }, data: { templateVersion: '2.0' } }),
    ).rejects.toMatchObject({
      // Prisma reports a trigger abort as P2003 ("foreign key"), but keeps SQLite's own message.
      meta: {
        driverAdapterError: {
          cause: {
            originalCode: 'SQLITE_CONSTRAINT_TRIGGER',
            originalMessage: 'material versions are immutable: insert a new version',
          },
        },
      },
    });
  });

  it('refuses a version number below 1 (CHECK constraint)', async () => {
    await newMaterial('dev-scope');

    await expect(
      db().materialVersion.create({
        data: { materialId: 'dev-scope', version: 0, templateVersion: '1.0' },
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

describe('lesson plans', () => {
  it('still cites the version it was built from after the material moves to a new one (CA9)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const first = await newMaterial('dev-conditions');
    const plan = await db().lessonPlan.create({
      data: {
        ...newPlan(trainer.id, 'cites-versions'),
        sources: { create: [{ materialVersionId: first.id }] },
      },
    });

    await db().materialVersion.create({
      data: { materialId: 'dev-conditions', version: 2, templateVersion: '1.0' },
    });
    await db().courseMaterial.update({
      where: { id: 'dev-conditions' },
      data: { currentVersion: 2 },
    });

    const stored = await db().lessonPlan.findUniqueOrThrow({
      where: { id: plan.id },
      include: { sources: { include: { materialVersion: { include: { material: true } } } } },
    });
    expect(stored.id).toMatch(UUID_V4);
    expect(
      stored.sources.map(({ materialVersion }) => ({
        materialId: materialVersion.materialId,
        citedVersion: materialVersion.version,
        currentVersion: materialVersion.material.currentVersion,
      })),
    ).toEqual([{ materialId: 'dev-conditions', citedVersion: 1, currentVersion: 2 }]);
  });

  it('refuses to delete a material version that a plan cites', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const version = await newMaterial('dev-strings');
    await db().lessonPlan.create({
      data: {
        ...newPlan(trainer.id, 'cited-version'),
        sources: { create: [{ materialVersionId: version.id }] },
      },
    });

    await expect(db().materialVersion.delete({ where: { id: version.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });

  it('refuses to delete a trainer who still has lesson plans', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    await db().lessonPlan.create({ data: newPlan(trainer.id, 'trainer-with-plan') });

    await expect(db().trainer.delete({ where: { id: trainer.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });

  it('keeps the plan without its group link or cache key when the group is purged', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const group = await db().learnerGroup.create({ data: newGroup(trainer.id) });
    const plan = await db().lessonPlan.create({
      data: { ...newPlan(trainer.id, 'purged-group'), groupId: group.id, groupProfileVersion: 1 },
    });

    await db().learnerGroup.delete({ where: { id: group.id } });

    await expect(db().lessonPlan.findUnique({ where: { id: plan.id } })).resolves.toMatchObject({
      groupId: null,
      cacheKey: null,
      groupProfileVersion: 1,
    });
  });

  it('refuses a plan linked to a group without the profile version (CHECK constraint)', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const group = await db().learnerGroup.create({ data: newGroup(trainer.id) });

    await expect(
      db().lessonPlan.create({ data: { ...newPlan(trainer.id, 'no-version'), groupId: group.id } }),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('refuses two plans with the same cache key for the same trainer', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    await db().lessonPlan.create({ data: newPlan(trainer.id, 'same-key') });

    await expect(
      db().lessonPlan.create({ data: newPlan(trainer.id, 'same-key') }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('accepts the same cache key for two trainers (the cache never crosses trainers)', async () => {
    const first = await db().trainer.create({ data: newTrainer() });
    const second = await db().trainer.create({ data: newTrainer() });
    await db().lessonPlan.create({ data: newPlan(first.id, 'shared-key') });

    await expect(
      db().lessonPlan.create({ data: newPlan(second.id, 'shared-key') }),
    ).resolves.toMatchObject({ trainerId: second.id });
  });

  it('deletes the sources of a plan together with the plan', async () => {
    const trainer = await db().trainer.create({ data: newTrainer() });
    const version = await newMaterial('dev-objects');
    const plan = await db().lessonPlan.create({
      data: {
        ...newPlan(trainer.id, 'deleted-plan'),
        sources: { create: [{ materialVersionId: version.id }] },
      },
    });

    await db().lessonPlan.delete({ where: { id: plan.id } });

    expect(await db().lessonPlanSource.count({ where: { planId: plan.id } })).toBe(0);
  });
});

describe('closed values', () => {
  it('lists exactly the values of the Zod schemas', () => {
    expect(Object.values(Participation)).toEqual(LowMediumHighSchema.options);
    expect(Object.values(MaterialCompetencyKind)).toEqual(MaterialCompetencyKindSchema.options);
    expect(Object.values(GenerationKind)).toEqual(GenerationKindSchema.options);
    expect(Object.values(MethodComfortLevel)).toEqual(MethodComfortLevelSchema.options);
    expect(Object.values(MethodExclusionReason)).toEqual(MethodExclusionReasonSchema.options);
  });
});
