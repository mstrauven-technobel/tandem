import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@tandem/db';
import type { FoundSection, TrainingCode } from '@tandem/schemas';
import {
  COURSE_MATERIAL_SEARCH,
  type CourseMaterialSearch,
  type MaterialSectionQuery,
} from './application/course-material-search.js';

/**
 * What the other modules may read of the course materials and the imported documents: the tables
 * stay in this module (architecture.md). Used by teaching-assistant to build a generation.
 */
@Injectable()
export class CourseMaterialsService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(COURSE_MATERIAL_SEARCH) private readonly search: CourseMaterialSearch,
  ) {}

  /**
   * The sections closest to the notion, in the current version of their material (CA7): read
   * through the MCP server (n° 20), which keeps only the current version.
   */
  searchSections(query: MaterialSectionQuery, limit: number): Promise<FoundSection[]> {
    return this.search.searchSections(query, limit);
  }

  /** Whether a generation may cite this document: of this training, and not withdrawn (ADR-0005). */
  async isCitableDocument(documentId: string, trainingCode: TrainingCode): Promise<boolean> {
    const document = await this.prisma.referenceDocument.findFirst({
      where: { id: documentId, trainingCode, deletedAt: null },
      select: { id: true },
    });
    return document !== null;
  }

  /**
   * The training of an active document, or null if it is unknown or deleted: teaching-assistant
   * checks it is taught before showing the generations that cite it (n° 23).
   */
  async getActiveDocumentTraining(documentId: string): Promise<string | null> {
    const document = await this.prisma.referenceDocument.findFirst({
      where: { id: documentId, deletedAt: null },
      select: { trainingCode: true },
    });
    return document?.trainingCode ?? null;
  }
}
