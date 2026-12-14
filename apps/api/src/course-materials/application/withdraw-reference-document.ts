// Withdrawal of a reference document (ADR-0005): its chunks leave ChromaDB first, then its row is
// marked with `deleted_at`. The row stays: the generations that cite it keep their sources, and a
// reimport of the same file reactivates it under the same id.
import type { PrismaClient } from '@tandem/db';
import type { VectorStore } from '@tandem/vector-store';

export interface ReferenceDocumentWithdrawal {
  documentId: string;
  /** The organization of the current trainer, never a value sent by the client. */
  owner: string;
  /** The trainings the current trainer teaches: they withdraw only documents of these. */
  trainingCodes: string[];
}

/**
 * `NOT_FOUND`: unknown, already withdrawn, of another owner or of a training the trainer does not
 * teach. One answer for all: a trainer learns nothing of the documents they cannot see.
 */
export type ReferenceDocumentWithdrawalResult = 'WITHDRAWN' | 'NOT_FOUND';

export class WithdrawReferenceDocument {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly vectorStore: VectorStore,
  ) {}

  async execute(request: ReferenceDocumentWithdrawal): Promise<ReferenceDocumentWithdrawalResult> {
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

    // This order (ADR-0005): if the second step fails, the document is no longer searchable but
    // still listed, and the trainer can withdraw it again safely (removing no chunk is no error).
    await this.vectorStore.removeReferenceDocument(document.id);
    await this.prisma.referenceDocument.update({
      where: { id: document.id },
      data: { deletedAt: new Date() },
    });
    return 'WITHDRAWN';
  }
}
