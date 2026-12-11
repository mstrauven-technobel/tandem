-- Every version keeps the material as validated by Zod, so the MCP server can read it back whole,
-- in the canvas format (ADR-0004, revision of 2026-12-11).
-- Nullable: the versions indexed before this migration have no content yet. `npm run index` fills
-- it, once; the database keeps its generations (no reset needed).

-- AlterTable
ALTER TABLE "material_versions" ADD COLUMN "content" JSONB;

-- Hand-written: a version stays immutable, except that its missing content may be filled once.
-- Every other column must stay as it was; a content already there can never change.
DROP TRIGGER "material_versions_immutable";
CREATE TRIGGER "material_versions_immutable"
BEFORE UPDATE ON "material_versions"
WHEN NOT (
    OLD."content" IS NULL AND NEW."content" IS NOT NULL
    AND NEW."id" = OLD."id"
    AND NEW."material_id" = OLD."material_id"
    AND NEW."version" = OLD."version"
    AND NEW."template_version" = OLD."template_version"
    AND NEW."content_hash" = OLD."content_hash"
    AND NEW."created_at" = OLD."created_at"
)
BEGIN
    SELECT RAISE(ABORT, 'material versions are immutable: insert a new version');
END;
