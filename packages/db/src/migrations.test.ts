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
        cacheKey: 'old-key',
        attempts: 2,
        reviewNotes: [],
        validatedAt: null,
        materialSources: [{ generationId: 'plan-1', materialVersionId: 1 }],
      });
    } finally {
      await prisma.$disconnect();
    }
  });
});
