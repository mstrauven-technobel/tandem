-- ADR-0006, revision of 2026-12-15: the cache, the REJECTED status and the judge's notes were never
-- used by the code (no key computed, no route that rejects, no judge in V1). Hand-edited from the
-- script of `prisma migrate diff`: Prisma does not model the CHECK and the triggers below.

-- No route ever wrote a REJECTED generation; if one exists, it was never exported. Deleted while
-- the foreign keys are on, so that its sources go with it (CASCADE).
DELETE FROM "generations" WHERE "status" = 'REJECTED';

-- It cleared generations.cache_key, which disappears. The purge of a group still unlinks its
-- generations (SET NULL on group_id).
DROP TRIGGER "learner_groups_purge_clears_generation_cache";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_generations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trainer_id" TEXT NOT NULL,
    "group_id" TEXT,
    "group_profile_version" INTEGER,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_VALIDATION',
    "settings" JSONB NOT NULL,
    "content" JSONB NOT NULL,
    "valid" BOOLEAN NOT NULL,
    "attempts" INTEGER NOT NULL,
    "remaining_errors" JSONB NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validated_at" DATETIME,
    -- Hand-written, as in 20261204122344_rename_lesson_plans_to_generations: a generation linked to
    -- a group gives the profile version.
    CONSTRAINT "generations_group_version_check" CHECK ("group_id" IS NULL OR "group_profile_version" IS NOT NULL),
    CONSTRAINT "generations_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generations_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "learner_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_generations" ("attempts", "content", "created_at", "group_id", "group_profile_version", "id", "kind", "remaining_errors", "settings", "status", "trainer_id", "valid", "validated_at") SELECT "attempts", "content", "created_at", "group_id", "group_profile_version", "id", "kind", "remaining_errors", "settings", "status", "trainer_id", "valid", "validated_at" FROM "generations";
DROP TABLE "generations";
ALTER TABLE "new_generations" RENAME TO "generations";
-- The unique index on (trainer_id, cache_key) was also the index on trainer_id.
CREATE INDEX "generations_trainer_id_idx" ON "generations"("trainer_id");
CREATE INDEX "generations_group_id_idx" ON "generations"("group_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Dropping the table dropped its trigger: written again, without review_notes. An approved
-- generation is what the trainer validated: its content columns never change. Not group_id (the
-- purge of the group must still work), and no trigger on DELETE ("delete my profile", RGPD).
-- OLD.status: approving a pending generation stays allowed.
CREATE TRIGGER "generations_approved_immutable"
BEFORE UPDATE OF "kind", "content", "settings", "status", "remaining_errors", "validated_at" ON "generations"
WHEN OLD."status" = 'APPROVED'
BEGIN
    SELECT RAISE(ABORT, 'approved generations are immutable');
END;
