-- Increment 5c (ADR-0006, revised 2026-12-04): lesson_plans becomes generations, any kind, with a
-- status. Hand-edited: Prisma would only drop the old tables. Here the rows are copied first, and
-- the CHECK constraints and triggers that Prisma does not model are written again.

-- CreateTable
CREATE TABLE "generations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trainer_id" TEXT NOT NULL,
    "group_id" TEXT,
    "group_profile_version" INTEGER,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_VALIDATION',
    "cache_key" TEXT,
    "settings" JSONB NOT NULL,
    "content" JSONB NOT NULL,
    "valid" BOOLEAN NOT NULL,
    "attempts" INTEGER NOT NULL,
    "remaining_errors" JSONB NOT NULL,
    "review_notes" JSONB NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validated_at" DATETIME,
    -- Hand-written (Prisma does not model CHECK): a generation linked to a group gives the profile version.
    CONSTRAINT "generations_group_version_check" CHECK ("group_id" IS NULL OR "group_profile_version" IS NOT NULL),
    -- Hand-written: a rejected generation leaves the cache, so that the same inputs can be generated again.
    CONSTRAINT "generations_rejected_without_cache_check" CHECK ("status" <> 'REJECTED' OR "cache_key" IS NULL),
    CONSTRAINT "generations_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generations_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "learner_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generation_material_sources" (
    "generation_id" TEXT NOT NULL,
    "material_version_id" INTEGER NOT NULL,

    PRIMARY KEY ("generation_id", "material_version_id"),
    CONSTRAINT "generation_material_sources_generation_id_fkey" FOREIGN KEY ("generation_id") REFERENCES "generations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generation_material_sources_material_version_id_fkey" FOREIGN KEY ("material_version_id") REFERENCES "material_versions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Copy the existing rows: they were never validated by a trainer, and had no judge yet.
-- `METHOD` was renamed `TEACHING_METHOD` in increment 4c (SQLite stores the enum as text).
INSERT INTO "generations" (
    "id", "trainer_id", "group_id", "group_profile_version", "kind", "status", "cache_key",
    "settings", "content", "valid", "attempts", "remaining_errors", "review_notes", "created_at"
)
SELECT
    "id", "trainer_id", "group_id", "group_profile_version",
    CASE "kind" WHEN 'METHOD' THEN 'TEACHING_METHOD' ELSE "kind" END,
    'PENDING_VALIDATION', "cache_key",
    "settings", "content", "valid", "attempts", "remaining_errors", '[]', "created_at"
FROM "lesson_plans";

INSERT INTO "generation_material_sources" ("generation_id", "material_version_id")
SELECT "plan_id", "material_version_id" FROM "lesson_plan_sources";

-- The purge trigger updates lesson_plans: drop it before the table, written again below.
DROP TRIGGER "learner_groups_purge_clears_plan_cache";

-- DropTable (sources first: they reference the plans)
DROP TABLE "lesson_plan_sources";
DROP TABLE "lesson_plans";

-- CreateIndex
CREATE INDEX "generations_group_id_idx" ON "generations"("group_id");

-- CreateIndex
CREATE UNIQUE INDEX "generations_trainer_id_cache_key_key" ON "generations"("trainer_id", "cache_key");

-- CreateIndex
CREATE INDEX "generation_material_sources_material_version_id_idx" ON "generation_material_sources"("material_version_id");

-- Hand-written (Prisma does not model triggers).
-- Purging a group also clears the cache key of its generations: the key may be derived from the
-- group id. BEFORE DELETE, because the SET NULL on generations.group_id runs during the delete itself.
CREATE TRIGGER "learner_groups_purge_clears_generation_cache"
BEFORE DELETE ON "learner_groups"
BEGIN
    UPDATE "generations" SET "cache_key" = NULL WHERE "group_id" = OLD."id";
END;

-- An approved generation is what the trainer validated and exported: its content columns never
-- change. Not group_id nor cache_key (the purge of the group must still work), and no trigger on
-- DELETE ("delete my profile", RGPD). OLD.status: approving a pending generation stays allowed.
CREATE TRIGGER "generations_approved_immutable"
BEFORE UPDATE OF "kind", "content", "settings", "status", "remaining_errors", "review_notes", "validated_at" ON "generations"
WHEN OLD."status" = 'APPROVED'
BEGIN
    SELECT RAISE(ABORT, 'approved generations are immutable');
END;
