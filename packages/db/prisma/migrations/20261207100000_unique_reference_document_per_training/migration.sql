-- DropIndex
DROP INDEX "reference_documents_fingerprint_key";

-- CreateIndex
CREATE UNIQUE INDEX "reference_documents_owner_training_code_fingerprint_key" ON "reference_documents"("owner", "training_code", "fingerprint");

