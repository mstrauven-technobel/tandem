// The trainer's edit of a lesson plan before validating it (ADR-0006: the edit changes the JSON,
// revalidated by Zod and the rules of the plan, never by the LLM). Only texts and durations
// change (`keepsLessonPlanFrame`), so the sources and their stored rows stay as generated.
import type { PrismaClient } from '@tandem/db';
import {
  type CreatedLessonPlan,
  type LessonPlanProposal,
  LessonPlanProposalSchema,
  type RemainingError,
} from '@tandem/schemas';
import { lessonPlanCitedSources, checkLessonPlan } from '../../domain/lesson-plan-rules.js';
import { keepsLessonPlanFrame } from '../../domain/lesson-plan-edit.js';
import {
  storedLessonPlanSettings,
  storedRemainingErrors,
} from '../generation/generation-json-columns.js';

export type UpdateLessonPlanContentResult =
  | { status: 'UPDATED'; plan: CreatedLessonPlan }
  | { status: 'NOT_FOUND' | 'NOT_PENDING' | 'FRAME_CHANGED' };

export class UpdateLessonPlanContent {
  constructor(private readonly prisma: PrismaClient) {}

  async execute(
    trainerId: string,
    generationId: string,
    edited: LessonPlanProposal,
  ): Promise<UpdateLessonPlanContentResult> {
    // Another trainer's plan is "not found", like one that does not exist (A01).
    const stored = await this.prisma.generation.findFirst({
      where: { id: generationId, trainerId, kind: 'LESSON_PLAN' },
      select: { status: true, settings: true, content: true, remainingErrors: true },
    });
    if (!stored) return { status: 'NOT_FOUND' };
    if (stored.status !== 'PENDING_VALIDATION') return { status: 'NOT_PENDING' };

    // Stored by this API, so parsed without fallback: a stored plan that fails is a bug.
    const original = LessonPlanProposalSchema.parse(stored.content);
    if (!keepsLessonPlanFrame(original, edited)) return { status: 'FRAME_CHANGED' };
    const settings = storedLessonPlanSettings(stored.settings);

    // The sources did not change, so neither did their check: the excerpts given to the LLM are
    // not stored, the sources it cited count as given, and the UNKNOWN_SOURCE found at
    // generation are kept as they were (same blocks, same positions).
    const unknownSources = storedRemainingErrors(stored.remainingErrors).filter(
      ({ rule }) => rule === 'UNKNOWN_SOURCE',
    );
    const remainingErrors: RemainingError[] = [
      ...checkLessonPlan(edited, settings, lessonPlanCitedSources(original)).map(
        ({ rule, location }) => ({
          rule,
          location,
        }),
      ),
      ...unknownSources,
    ];

    // The status in the condition: approved in between, the plan is not changed (the trigger
    // `generations_approved_immutable` would refuse it anyway).
    const { count } = await this.prisma.generation.updateMany({
      where: { id: generationId, trainerId, status: 'PENDING_VALIDATION' },
      data: { content: edited, remainingErrors, valid: remainingErrors.length === 0 },
    });
    if (count === 0) return { status: 'NOT_PENDING' };
    return {
      status: 'UPDATED',
      plan: { generationId, proposal: edited, settings, remainingErrors },
    };
  }
}
