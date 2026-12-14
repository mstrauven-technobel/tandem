// The trainer's generations, for the home page (n° 26) and before the deletion of a reference
// document (ADR-0005). Read only; another trainer's generation is never listed (A01).
import type { Prisma, PrismaClient } from '@tandem/db';
import type { GenerationSummary, ReferenceDocumentCitations } from '@tandem/schemas';
import { overviewFields, toGenerationOverview } from './generation-overview.js';
import { storedRemainingErrors } from './generation-json-columns.js';

/**
 * Two entry points rather than `execute`: both lists are the same summaries of the same query,
 * filtered differently.
 */
export class ListGenerations {
  constructor(private readonly prisma: PrismaClient) {}

  /** Most recent first. A rejected generation was replaced: it is not shown again. */
  listForTrainer(trainerId: string): Promise<GenerationSummary[]> {
    return this.summaries({ trainerId, status: { not: 'REJECTED' } });
  }

  /**
   * The generations that cite a reference document, shown before its deletion (ADR-0005): the
   * trainer's own in full, the others' as a number only (nothing of their work is revealed).
   */
  async listCitingDocument(
    trainerId: string,
    documentId: string,
  ): Promise<ReferenceDocumentCitations> {
    const cites = { documentSources: { some: { referenceDocumentId: documentId } } };
    const [generations, otherTrainerCount] = await Promise.all([
      this.summaries({ trainerId, status: { not: 'REJECTED' }, ...cites }),
      this.prisma.generation.count({
        where: { trainerId: { not: trainerId }, status: { not: 'REJECTED' }, ...cites },
      }),
    ]);
    return { generations, otherTrainerCount };
  }

  private async summaries(where: Prisma.GenerationWhereInput): Promise<GenerationSummary[]> {
    const rows = await this.prisma.generation.findMany({
      where,
      select: overviewFields,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      ...toGenerationOverview(row),
      kind: row.kind,
      remainingErrorCount: storedRemainingErrors(row.remainingErrors).length,
    }));
  }
}
