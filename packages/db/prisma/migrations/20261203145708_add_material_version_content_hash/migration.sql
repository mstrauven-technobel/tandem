-- Every version records the SHA-256 of its content, so a version number always means the same
-- content (the indexer refuses a changed content under an existing version).
--
-- Not applicable to a database that already holds material versions (required column, no
-- default): course materials are no longer seeded, so reset the database, seed, then index.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_material_versions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "material_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "template_version" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Hand-written, as in add_materials_and_lesson_plans: rebuilding the table drops it.
    CONSTRAINT "material_versions_version_check" CHECK ("version" >= 1),
    CONSTRAINT "material_versions_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "course_materials" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
INSERT INTO "new_material_versions" ("created_at", "id", "material_id", "template_version", "version") SELECT "created_at", "id", "material_id", "template_version", "version" FROM "material_versions";
DROP TABLE "material_versions";
ALTER TABLE "new_material_versions" RENAME TO "material_versions";
CREATE UNIQUE INDEX "material_versions_material_id_version_key" ON "material_versions"("material_id", "version");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Hand-written: DROP TABLE removed the trigger of add_materials_and_lesson_plans.
-- A material version is never modified: a new version is a new row (CA7, CA9).
CREATE TRIGGER "material_versions_immutable"
BEFORE UPDATE ON "material_versions"
BEGIN
    SELECT RAISE(ABORT, 'material versions are immutable: insert a new version');
END;
