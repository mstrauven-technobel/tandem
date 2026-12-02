-- CreateTable
CREATE TABLE "course_materials" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "training_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "current_version" INTEGER NOT NULL,
    -- Hand-written (Prisma does not model CHECK).
    CONSTRAINT "course_materials_current_version_check" CHECK ("current_version" >= 1),
    CONSTRAINT "course_materials_training_code_fkey" FOREIGN KEY ("training_code") REFERENCES "trainings" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "material_versions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "material_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "template_version" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Hand-written (Prisma does not model CHECK).
    CONSTRAINT "material_versions_version_check" CHECK ("version" >= 1),
    CONSTRAINT "material_versions_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "course_materials" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateTable
CREATE TABLE "material_competencies" (
    "material_version_id" INTEGER NOT NULL,
    "competency_code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,

    PRIMARY KEY ("material_version_id", "competency_code"),
    CONSTRAINT "material_competencies_material_version_id_fkey" FOREIGN KEY ("material_version_id") REFERENCES "material_versions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "material_competencies_competency_code_fkey" FOREIGN KEY ("competency_code") REFERENCES "competencies" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "lesson_plans" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trainer_id" TEXT NOT NULL,
    "group_id" TEXT,
    "group_profile_version" INTEGER,
    "kind" TEXT NOT NULL,
    "cache_key" TEXT,
    "settings" JSONB NOT NULL,
    "content" JSONB NOT NULL,
    "valid" BOOLEAN NOT NULL,
    "attempts" INTEGER NOT NULL,
    "remaining_errors" JSONB NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Hand-written (Prisma does not model CHECK): a plan linked to a group gives the profile version.
    CONSTRAINT "lesson_plans_group_version_check" CHECK ("group_id" IS NULL OR "group_profile_version" IS NOT NULL),
    CONSTRAINT "lesson_plans_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "lesson_plans_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "learner_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "lesson_plan_sources" (
    "plan_id" TEXT NOT NULL,
    "material_version_id" INTEGER NOT NULL,

    PRIMARY KEY ("plan_id", "material_version_id"),
    CONSTRAINT "lesson_plan_sources_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "lesson_plans" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "lesson_plan_sources_material_version_id_fkey" FOREIGN KEY ("material_version_id") REFERENCES "material_versions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "course_materials_training_code_idx" ON "course_materials"("training_code");

-- CreateIndex
CREATE UNIQUE INDEX "material_versions_material_id_version_key" ON "material_versions"("material_id", "version");

-- CreateIndex
CREATE INDEX "material_competencies_competency_code_idx" ON "material_competencies"("competency_code");

-- CreateIndex
CREATE INDEX "lesson_plans_group_id_idx" ON "lesson_plans"("group_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_plans_trainer_id_cache_key_key" ON "lesson_plans"("trainer_id", "cache_key");

-- CreateIndex
CREATE INDEX "lesson_plan_sources_material_version_id_idx" ON "lesson_plan_sources"("material_version_id");

-- Hand-written (Prisma does not model triggers).
-- A material version is never modified: a new version is a new row (CA7, CA9).
CREATE TRIGGER "material_versions_immutable"
BEFORE UPDATE ON "material_versions"
BEGIN
    SELECT RAISE(ABORT, 'material versions are immutable: insert a new version');
END;

-- Purging a group also clears the cache key of its plans: the key may be derived from the group id.
-- BEFORE DELETE, because the SET NULL on lesson_plans.group_id runs during the delete itself.
CREATE TRIGGER "learner_groups_purge_clears_plan_cache"
BEFORE DELETE ON "learner_groups"
BEGIN
    UPDATE "lesson_plans" SET "cache_key" = NULL WHERE "group_id" = OLD."id";
END;
