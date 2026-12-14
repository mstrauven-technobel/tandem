// The active reference documents of the trainings a trainer teaches (n° 23): the list of the
// screen. A withdrawn document is never listed (ADR-0005). Read only, Prisma directly (ADR-0007).
import type { PrismaClient } from '@tandem/db';
import { type ReferenceDocumentSummary, TrainingCodeSchema } from '@tandem/schemas';
import { z } from 'zod';

/** The JSON column `flagged_pages`: page numbers, counted from 1. */
const PageNumbersSchema = z.array(z.int().positive());

export class ListReferenceDocuments {
  constructor(private readonly prisma: PrismaClient) {}

  /** Most recent first. `trainingCodes`: those the current trainer teaches, never sent by the client. */
  async execute(owner: string, trainingCodes: string[]): Promise<ReferenceDocumentSummary[]> {
    const rows = await this.prisma.referenceDocument.findMany({
      where: { owner, trainingCode: { in: trainingCodes }, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      documentId: row.id,
      title: row.title,
      // Text columns: read back through their schemas.
      trainingCode: TrainingCodeSchema.parse(row.trainingCode),
      confidentiality: row.confidentiality,
      pageCount: row.pageCount,
      flaggedPages: PageNumbersSchema.parse(row.flaggedPages),
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
