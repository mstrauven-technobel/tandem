// Deletion of a reference document (ADR-0005), a logical one: its row is marked with `deleted_at`,
// then its chunks leave ChromaDB. The row stays: the generations that cite it keep their sources,
// and a reimport of the same file reactivates it under the same id.
import { Logger } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type { VectorStore } from '@tandem/vector-store';

export interface ReferenceDocumentDeletion {
  documentId: string;
  /** The organization of the current trainer, never a value sent by the client. */
  owner: string;
  /** The trainings the current trainer teaches: they delete only documents of these. */
  trainingCodes: string[];
}

/**
 * `NOT_FOUND`: unknown, already deleted, of another owner or of a training the trainer does not
 * teach. One answer for all: a trainer learns nothing of the documents they cannot see.
 */
export type ReferenceDocumentDeletionResult = 'DELETED' | 'NOT_FOUND';

/**
 * Longest wait for ChromaDB to remove the chunks, as for the compensation of an import. The import
 * lock is held meanwhile: without it, an index that never answers would block every import.
 */
const REMOVAL_WAIT_MS = 10_000;

export class DeleteReferenceDocument {
  private readonly logger = new Logger(DeleteReferenceDocument.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly vectorStore: VectorStore,
    /** The tests lower it; the application keeps `REMOVAL_WAIT_MS`. */
    private readonly removalWaitMs = REMOVAL_WAIT_MS,
  ) {}

  async execute(request: ReferenceDocumentDeletion): Promise<ReferenceDocumentDeletionResult> {
    const document = await this.prisma.referenceDocument.findFirst({
      where: {
        id: request.documentId,
        owner: request.owner,
        trainingCode: { in: request.trainingCodes },
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!document) return 'NOT_FOUND';

    // This order (ADR-0005, revision of 2026-12-15): marked first, so a listed document always
    // has its chunks (a reimport answers ALREADY_INDEXED to a listed one). Chunks not removed: the
    // mark is taken back, the document stays listed and the trainer deletes it again safely
    // (removing no chunk is no error).
    await this.updateDeletedAt(document.id, new Date());
    try {
      await this.removeChunks(document.id);
    } catch (error) {
      // Best effort: the error that matters is the first one, rethrown whatever happens here.
      await this.updateDeletedAt(document.id, null).catch(() => {
        // A09: the id only. Its chunks are never searched (the document is not active); to purge
        // them, reimport the file, then delete it (ADR-0005).
        this.logger.error(
          `Chunks of deleted reference document ${document.id} may be left in the index`,
        );
      });
      throw error;
    }
    return 'DELETED';
  }

  /** `null` takes the mark back. */
  private async updateDeletedAt(documentId: string, deletedAt: Date | null): Promise<void> {
    await this.prisma.referenceDocument.update({ where: { id: documentId }, data: { deletedAt } });
  }

  /**
   * Rejects if ChromaDB fails or has not answered in `removalWaitMs`. An answer that comes later
   * may still remove the chunks of a document listed again: deleting it again repairs it.
   */
  private async removeChunks(documentId: string): Promise<void> {
    let giveUp: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.vectorStore.removeReferenceDocument(documentId),
        new Promise<never>((_, reject) => {
          giveUp = setTimeout(
            () => reject(new Error('The index did not remove the chunks in time')),
            this.removalWaitMs,
          );
        }),
      ]);
    } finally {
      clearTimeout(giveUp);
    }
  }
}
