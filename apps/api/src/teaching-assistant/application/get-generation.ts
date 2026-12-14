// One generation of the trainer, read again for its page after a reload (n° 26). Read only.
import type { PrismaClient } from '@tandem/db';
import {
  type GenerationDetail,
  LessonPlanProposalSchema,
  GeneratedTeachingMethodSchema,
} from '@tandem/schemas';
import { overviewFields, toGenerationOverview } from './generation-overview.js';
import { storedLessonPlanSettings, storedRemainingErrors } from './generation-json-columns.js';

export class GetGeneration {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Null when not found, another trainer's or of a kind not shown in V1: all answer 404. Filtered
   * by trainer in the query itself (A01), never checked after reading.
   */
  async execute(trainerId: string, generationId: string): Promise<GenerationDetail | null> {
    const row = await this.prisma.generation.findFirst({
      where: { id: generationId, trainerId },
      select: { ...overviewFields, content: true },
    });
    if (!row) return null;
    const remainingErrors = storedRemainingErrors(row.remainingErrors);
    switch (row.kind) {
      case 'LESSON_PLAN':
        return {
          ...toGenerationOverview(row),
          kind: 'LESSON_PLAN',
          lessonPlan: {
            generationId,
            proposal: LessonPlanProposalSchema.parse(row.content),
            settings: storedLessonPlanSettings(row.settings),
            remainingErrors,
          },
        };
      case 'TEACHING_METHOD':
        return {
          ...toGenerationOverview(row),
          kind: 'TEACHING_METHOD',
          teachingMethod: {
            generationId,
            proposal: GeneratedTeachingMethodSchema.parse(row.content),
            remainingErrors,
          },
        };
      default:
        return null;
    }
  }
}
