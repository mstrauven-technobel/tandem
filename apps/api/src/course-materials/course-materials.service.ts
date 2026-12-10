import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@tandem/db';
import type { TrainingCode } from '@tandem/schemas';

/**
 * What the other modules may read of the course materials and the imported documents: the tables
 * stay in this module (architecture.md). Used by teaching-assistant to build a generation.
 */
@Injectable()
export class CourseMaterialsService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  /**
   * The current version of each material (a material unknown to SQLite is absent). A search result
   * of another version is left out: a safety net if the index still holds an old version.
   */
  async currentVersions(materialIds: readonly string[]): Promise<Map<string, number>> {
    const materials = await this.prisma.courseMaterial.findMany({
      where: { id: { in: [...materialIds] } },
      select: { id: true, currentVersion: true },
    });
    return new Map(materials.map(({ id, currentVersion }) => [id, currentVersion]));
  }

  /** Whether a generation may cite this document: of this training, and not withdrawn (ADR-0005). */
  async isCitableDocument(documentId: string, trainingCode: TrainingCode): Promise<boolean> {
    const document = await this.prisma.referenceDocument.findFirst({
      where: { id: documentId, trainingCode, deletedAt: null },
      select: { id: true },
    });
    return document !== null;
  }
}
