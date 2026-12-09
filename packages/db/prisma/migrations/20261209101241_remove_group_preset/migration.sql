/*
  Warnings:

  - You are about to drop the column `preset_id` on the `learner_groups` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_learner_groups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "training_code" TEXT NOT NULL,
    "trainer_id" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "participation" TEXT NOT NULL,
    "backgrounds" JSONB NOT NULL,
    "experience" JSONB NOT NULL,
    "soft_skills" JSONB NOT NULL,
    "sources" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "end_date" DATETIME NOT NULL,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "learner_groups_training_code_fkey" FOREIGN KEY ("training_code") REFERENCES "trainings" ("code") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "learner_groups_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_learner_groups" ("backgrounds", "end_date", "experience", "id", "participation", "size", "soft_skills", "sources", "trainer_id", "training_code", "updated_at", "version") SELECT "backgrounds", "end_date", "experience", "id", "participation", "size", "soft_skills", "sources", "trainer_id", "training_code", "updated_at", "version" FROM "learner_groups";
DROP TABLE "learner_groups";
ALTER TABLE "new_learner_groups" RENAME TO "learner_groups";
CREATE INDEX "learner_groups_trainer_id_idx" ON "learner_groups"("trainer_id");
CREATE INDEX "learner_groups_training_code_idx" ON "learner_groups"("training_code");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Dropping the table dropped its trigger: recreated as in 20261204122344_rename_lesson_plans_to_generations.
-- Purging a group also clears the cache key of its generations: the key may be derived from the group id.
CREATE TRIGGER "learner_groups_purge_clears_generation_cache"
BEFORE DELETE ON "learner_groups"
BEGIN
    UPDATE "generations" SET "cache_key" = NULL WHERE "group_id" = OLD."id";
END;
