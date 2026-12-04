-- CreateTable
CREATE TABLE "reference_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "training_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "page_count" INTEGER NOT NULL,
    "flagged_pages" JSONB NOT NULL,
    "owner" TEXT NOT NULL,
    "confidentiality" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" DATETIME,
    CONSTRAINT "reference_documents_training_code_fkey" FOREIGN KEY ("training_code") REFERENCES "trainings" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generation_document_sources" (
    "generation_id" TEXT NOT NULL,
    "reference_document_id" TEXT NOT NULL,
    "page" INTEGER NOT NULL,

    PRIMARY KEY ("generation_id", "reference_document_id", "page"),
    CONSTRAINT "generation_document_sources_generation_id_fkey" FOREIGN KEY ("generation_id") REFERENCES "generations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generation_document_sources_reference_document_id_fkey" FOREIGN KEY ("reference_document_id") REFERENCES "reference_documents" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateIndex
CREATE UNIQUE INDEX "reference_documents_fingerprint_key" ON "reference_documents"("fingerprint");

-- CreateIndex
CREATE INDEX "reference_documents_training_code_idx" ON "reference_documents"("training_code");

-- CreateIndex
CREATE INDEX "generation_document_sources_reference_document_id_idx" ON "generation_document_sources"("reference_document_id");
