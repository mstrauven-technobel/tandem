import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@tandem/db';
import {
  type Competency,
  type CompetencyCode,
  CompetencySchema,
  type TrainingCode,
} from '@tandem/schemas';

/**
 * The competencies module (simple form): the only one that reads the `competencies` and
 * `competency_prerequisites` tables (architecture.md).
 */
@Injectable()
export class CompetenciesService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  /**
   * What the given competencies require, as "`competencyCode` requires `prerequisiteCode`" pairs.
   * Which of these pairs matter is the caller's rule (ADR-0011), not this module's.
   */
  async listPrerequisitePairs(
    codes: readonly CompetencyCode[],
  ): Promise<{ competencyCode: CompetencyCode; prerequisiteCode: CompetencyCode }[]> {
    if (codes.length === 0) return [];
    return this.prisma.competencyPrerequisite.findMany({
      where: { competencyCode: { in: [...codes] } },
      select: { competencyCode: true, prerequisiteCode: true },
      orderBy: [{ competencyCode: 'asc' }, { prerequisiteCode: 'asc' }],
    });
  }

  /**
   * The framework of a training: what the group profile form ticks and prefills (`applyPersona`).
   * Checked by `CompetencySchema` after the read: `level_descriptions` is a JSON column, which
   * accepts any JSON.
   */
  async listForTraining(trainingCode: TrainingCode): Promise<Competency[]> {
    const rows = await this.prisma.competency.findMany({
      where: { trainingCode },
      select: {
        code: true,
        trainingCode: true,
        label: true,
        levelDescriptions: true,
        prerequisites: { select: { prerequisiteCode: true }, orderBy: { prerequisiteCode: 'asc' } },
      },
      orderBy: { code: 'asc' },
    });
    return rows.map(({ prerequisites, ...competency }) =>
      CompetencySchema.parse({
        ...competency,
        prerequisites: prerequisites.map((pair) => pair.prerequisiteCode),
      }),
    );
  }
}
