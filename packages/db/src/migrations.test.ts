// Migrations that move existing rows: the schema tests start from an empty database, so they never
// see a row being copied. Here the rows are written with the old schema, then migrated.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient } from './client.js';
import { GenerationKind, GenerationStatus } from './generated/prisma/enums.js';
import { applyMigrations } from './testing/apply-migrations.js';

const BEFORE_GENERATIONS = '20261203145708_add_material_version_content_hash';
const RENAME_TO_GENERATIONS = '20261204122344_rename_lesson_plans_to_generations';
const BEFORE_UNUSED_COLUMNS_REMOVED = '20261211210115_add_material_version_content';
const REMOVE_UNUSED_COLUMNS = '20261215150000_remove_unused_generation_columns';

let tempDir: string;
let dbFile: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'tandem-migration-'));
  dbFile = join(tempDir, 'test.db');
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe('rename_lesson_plans_to_generations', () => {
  it('copies the lesson plans and their sources into the generations', async () => {
    applyMigrations(dbFile, { to: BEFORE_GENERATIONS });
    const oldSchema = new DatabaseSync(dbFile);
    try {
      oldSchema.exec(`
        INSERT INTO trainings (code, label) VALUES ('DEV', 'Développement');
        INSERT INTO trainers (id, display_name, max_theory_block_min, day_length_min, break_every_min)
          VALUES ('trainer-1', 'Formateur Démo', 45, 420, 90);
        INSERT INTO course_materials (id, training_code, title, module, current_version)
          VALUES ('dev-loops', 'DEV', 'Les boucles', 'Bases', 1);
        INSERT INTO material_versions (id, material_id, version, template_version, content_hash)
          VALUES (1, 'dev-loops', 1, '1.0', 'test');
        INSERT INTO lesson_plans
          (id, trainer_id, kind, cache_key, settings, content, valid, attempts, remaining_errors)
          VALUES ('plan-1', 'trainer-1', 'METHOD', 'old-key', '{}', '{}', 1, 2, '[]');
        INSERT INTO lesson_plan_sources (plan_id, material_version_id) VALUES ('plan-1', 1);
      `);
    } finally {
      oldSchema.close();
    }

    applyMigrations(dbFile, { from: RENAME_TO_GENERATIONS });

    // Read through Prisma: the copied row must be readable with the new enums.
    const prisma = createPrismaClient(`file:${dbFile}`);
    try {
      await expect(
        prisma.generation.findUniqueOrThrow({
          where: { id: 'plan-1' },
          include: { materialSources: true },
        }),
      ).resolves.toMatchObject({
        trainerId: 'trainer-1',
        kind: GenerationKind.TEACHING_METHOD,
        status: GenerationStatus.PENDING_VALIDATION,
        attempts: 2,
        validatedAt: null,
        materialSources: [{ generationId: 'plan-1', materialVersionId: 1 }],
      });
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('remove_unused_generation_columns', () => {
  it('keeps the generations without their cache key and notes, and drops the rejected ones', async () => {
    applyMigrations(dbFile, { to: BEFORE_UNUSED_COLUMNS_REMOVED });
    const oldSchema = new DatabaseSync(dbFile);
    try {
      oldSchema.exec(`
        INSERT INTO trainings (code, label) VALUES ('DEV', 'Développement');
        INSERT INTO trainers (id, display_name, max_theory_block_min, day_length_min, break_every_min)
          VALUES ('trainer-1', 'Formateur Démo', 45, 420, 90);
        INSERT INTO learner_groups (id, training_code, trainer_id, size, participation, backgrounds,
            experience, soft_skills, sources, end_date, updated_at)
          VALUES ('group-1', 'DEV', 'trainer-1', 12, 'LOW', '[]', '[]', '[]', '["TRAINER"]',
            '2027-03-31', '2026-12-01');
        INSERT INTO course_materials (id, training_code, title, module, current_version)
          VALUES ('dev-loops', 'DEV', 'Les boucles', 'Bases', 1);
        INSERT INTO material_versions (id, material_id, version, template_version, content_hash, content)
          VALUES (1, 'dev-loops', 1, '1.0', 'test', '{}');
        INSERT INTO generations (id, trainer_id, group_id, group_profile_version, kind, status,
            cache_key, settings, content, valid, attempts, remaining_errors, review_notes)
          VALUES
            ('kept', 'trainer-1', 'group-1', 1, 'LESSON_PLAN', 'APPROVED', 'key-1', '{}', '{}',
              1, 1, '[]', '[]'),
            ('rejected', 'trainer-1', NULL, NULL, 'LESSON_PLAN', 'REJECTED', NULL, '{}', '{}',
              1, 1, '[]', '[]');
        INSERT INTO generation_material_sources (generation_id, material_version_id)
          VALUES ('kept', 1), ('rejected', 1);
      `);
    } finally {
      oldSchema.close();
    }

    applyMigrations(dbFile, { from: REMOVE_UNUSED_COLUMNS });

    const prisma = createPrismaClient(`file:${dbFile}`);
    try {
      await expect(
        prisma.generation.findMany({ include: { materialSources: true } }),
      ).resolves.toEqual([
        expect.objectContaining({
          id: 'kept',
          groupId: 'group-1',
          status: GenerationStatus.APPROVED,
          materialSources: [{ generationId: 'kept', materialVersionId: 1 }],
        }),
      ]);
      // The purge trigger that cleared the cache key is gone: deleting the group still unlinks.
      await prisma.learnerGroup.delete({ where: { id: 'group-1' } });
      await expect(
        prisma.generation.findUniqueOrThrow({ where: { id: 'kept' } }),
      ).resolves.toMatchObject({ groupId: null, groupProfileVersion: 1 });
      // The approved generation is still frozen (trigger written again).
      await expect(
        prisma.generation.update({ where: { id: 'kept' }, data: { content: { days: [] } } }),
      ).rejects.toMatchObject({
        // Prisma keeps SQLite's own message there, not in `message`.
        meta: {
          driverAdapterError: { cause: { originalMessage: 'approved generations are immutable' } },
        },
      });
    } finally {
      await prisma.$disconnect();
    }
  });
});
