// The trainer's edit of a lesson plan before validating it (ADR-0006: the edit changes the JSON,
// revalidated by Zod and the rules of the plan, never by the LLM). Only texts and durations
// change (`keepsLessonPlanFrame`), so the sources and their stored rows stay as generated.
import type { PrismaClient } from '@tandem/db';
import {
  type CreatedLessonPlan,
  type LessonPlanProposal,
  LessonPlanProposalSchema,
  LessonPlanSettingsSchema,
  type RemainingError,
} from '@tandem/schemas';
import { validateLessonPlan } from '../domain/lesson-plan.js';
import { keepsLessonPlanFrame } from '../domain/lesson-plan-edit.js';
import { citedSources } from './create-lesson-plan.js';

export type EditLessonPlanResult =
  | { status: 'EDITED'; plan: CreatedLessonPlan }
  | { status: 'NOT_FOUND' | 'NOT_PENDING' | 'FRAME_CHANGED' };

export class EditLessonPlan {
  constructor(private readonly prisma: PrismaClient) {}

  async execute(
    trainerId: string,
    generationId: string,
    edited: LessonPlanProposal,
  ): Promise<EditLessonPlanResult> {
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
    // The request's training and notion are stored next to the settings: not rule inputs.
    const storedSettings = Object.fromEntries(
      Object.entries(stored.settings as Record<string, unknown>).filter(
        ([key]) => key !== 'trainingCode' && key !== 'notion',
      ),
    );
    const settings = LessonPlanSettingsSchema.parse(storedSettings);

    // The sources did not change, so neither did their check: the excerpts given to the LLM are
    // not stored, the sources it cited count as given, and the UNKNOWN_SOURCE found at
    // generation are kept as they were (same blocks, same positions).
    const unknownSources = (stored.remainingErrors as RemainingError[]).filter(
      ({ rule }) => rule === 'UNKNOWN_SOURCE',
    );
    const remainingErrors: RemainingError[] = [
      ...validateLessonPlan(edited, settings, citedSources(original)).map(({ rule, location }) => ({
        rule,
        location,
      })),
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
      status: 'EDITED',
      plan: { generationId, proposal: edited, settings, remainingErrors },
    };
  }
}
