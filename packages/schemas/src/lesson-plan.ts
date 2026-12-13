// Lesson plan proposed by the LLM, and the settings it must respect.
// Zod checks the SHAPE only. The business rules (durations above 0, days numbered 1, 2, 3…,
// theory total, breaks…) live in the domain (`validateLessonPlan`): a violation there goes back to
// the LLM as a precise correction request, which a Zod error message would not be.
import { z } from 'zod';
import { ACTIVITY_CODES } from './activities.js';
import {
  DurationMinSchema,
  IdSchema,
  TextSchema,
  TrainingCodeSchema,
  uniqueArray,
} from './common.js';
import { GenerationSourceSchema, type RemainingError } from './generation.js';
import { MAX_PLAN_DAYS, NOTION_MAX_LENGTH, NOTION_MIN_LENGTH } from './limits.js';

/** Closed list (ADR-0012, revision of 2026-12-10): sent to the model as an enum, so it constrains the output too. */
export const ActivityCodeSchema = z.enum(ACTIVITY_CODES);

const blockBase = {
  title: z.string(),
  /** Checked by the domain rule INVALID_DURATION, not here. */
  durationMin: z.number(),
};

export const TheoryBlockSchema = z.strictObject({
  ...blockBase,
  kind: z.literal('THEORY'),
  /** Notions taught, as labelled in the course material (`CONCEPT` sections). */
  notions: z.array(z.string()),
  /**
   * The sections the notions come from (ADR-0012). At least one is a domain rule
   * (THEORY_SOURCE_MISSING), not a Zod error: it goes back to the LLM as a correction.
   */
  sources: z.array(GenerationSourceSchema),
});
export const PracticeBlockSchema = z.strictObject({ ...blockBase, kind: z.literal('PRACTICE') });
export const ActivityBlockSchema = z.strictObject({
  ...blockBase,
  kind: z.literal('ACTIVITY'),
  /** Matched against the imposed activities of the settings. */
  activityCode: ActivityCodeSchema,
});
export const RecapBlockSchema = z.strictObject({
  ...blockBase,
  kind: z.literal('RECAP'),
  /** Notions reviewed. */
  notions: z.array(z.string()),
});
export const BreakBlockSchema = z.strictObject({ ...blockBase, kind: z.literal('BREAK') });

export const LessonBlockSchema = z.discriminatedUnion('kind', [
  TheoryBlockSchema,
  PracticeBlockSchema,
  ActivityBlockSchema,
  RecapBlockSchema,
  BreakBlockSchema,
]);
export type TheoryBlock = z.infer<typeof TheoryBlockSchema>;
export type PracticeBlock = z.infer<typeof PracticeBlockSchema>;
export type ActivityBlock = z.infer<typeof ActivityBlockSchema>;
export type RecapBlock = z.infer<typeof RecapBlockSchema>;
export type BreakBlock = z.infer<typeof BreakBlockSchema>;
export type LessonBlock = z.infer<typeof LessonBlockSchema>;

export const LessonDaySchema = z.strictObject({
  /** Numbered 1, 2, 3… in the order of the plan: checked by the domain rule DAY_NUMBERING. */
  day: z.number(),
  blocks: z.array(LessonBlockSchema),
});
export type LessonDay = z.infer<typeof LessonDaySchema>;

export const StorylineHookSchema = z.strictObject({
  day: z.number(),
  sequence: z.number(),
  text: z.string(),
});
export type StorylineHook = z.infer<typeof StorylineHookSchema>;

export const StorylineSchema = z.strictObject({
  context: z.string(),
  hooks: z.array(StorylineHookSchema),
});
export type Storyline = z.infer<typeof StorylineSchema>;

export const LessonPlanProposalSchema = z.strictObject({
  storyline: StorylineSchema,
  /** `days`, not `content`: the stored generation already has a `content` column holding all this. */
  days: z.array(LessonDaySchema),
});
export type LessonPlanProposal = z.infer<typeof LessonPlanProposalSchema>;

export const MAX_DAY_LENGTH_MIN = 600;

/**
 * What neither the trainer preferences nor the request give (CA3), shared by the API that applies
 * them and the request screen that shows them. A hypothesis to confirm with trainers (ADR-0012):
 * about a third of a 7-hour day in theory.
 */
export const LESSON_PLAN_DEFAULTS = {
  dayCount: 1,
  theoryMinPerDay: 150,
} as const;

/**
 * Durations shared by the trainer preferences and the plan settings, declared once:
 * defaults < trainer preferences < request (recap, "Hiérarchie des paramètres").
 */
export const planDurationsShape = {
  dayLengthMin: DurationMinSchema.max(MAX_DAY_LENGTH_MIN),
  maxTheoryBlockMin: DurationMinSchema,
  /** Longest stretch without a break. */
  breakEveryMin: DurationMinSchema,
};

type PlanDurations = { dayLengthMin: number; maxTheoryBlockMin: number; breakEveryMin: number };

/** A theory block or a stretch without a break cannot be longer than the day itself. */
export function checkPlanDurations(durations: PlanDurations, ctx: z.RefinementCtx): void {
  if (durations.maxTheoryBlockMin > durations.dayLengthMin) {
    ctx.addIssue({
      code: 'custom',
      message: 'A theory block cannot be longer than the day',
      path: ['maxTheoryBlockMin'],
    });
  }
  if (durations.breakEveryMin > durations.dayLengthMin) {
    ctx.addIssue({
      code: 'custom',
      message: 'The stretch without a break cannot be longer than the day',
      path: ['breakEveryMin'],
    });
  }
}

/**
 * Settings come from the application (defaults < trainer preferences < request), not from the
 * LLM: here the values themselves are validated, because a wrong setting is a bug, not a
 * correction to send back.
 */
export const LessonPlanSettingsSchema = z
  .strictObject({
    /** Days of the plan, exactly (rule DAY_COUNT, ADR-0012). */
    dayCount: z.int().min(1).max(MAX_PLAN_DAYS),
    /** Requested theory time ("X hours" of CA2). Practice, activities and breaks come on top of it. */
    theoryDurationMin: DurationMinSchema,
    ...planDurationsShape,
    imposedActivities: uniqueArray(ActivityCodeSchema),
  })
  .superRefine((settings, ctx) => {
    checkPlanDurations(settings, ctx);
    // Otherwise no plan can meet THEORY_TOTAL and DAY_TOO_LONG: 4 paid calls for nothing (LLM10).
    if (settings.theoryDurationMin > settings.dayCount * settings.dayLengthMin) {
      ctx.addIssue({
        code: 'custom',
        message: 'The theory cannot be longer than all the days together',
        path: ['theoryDurationMin'],
      });
    }
  });
export type LessonPlanSettings = z.infer<typeof LessonPlanSettingsSchema>;

/**
 * What the trainer sends to ask for a plan (ADR-0012). Every setting is optional: the missing ones
 * come from the trainer preferences, then from the defaults (CA3). Checked together only once
 * completed, as `LessonPlanSettings`.
 */
export const LessonPlanRequestSchema = z.strictObject({
  trainingCode: TrainingCodeSchema,
  /** The query of the search, as for a teaching method card. */
  notion: TextSchema.min(NOTION_MIN_LENGTH).max(NOTION_MAX_LENGTH),
  /** Without a group, a standard plan (ADR-0003). */
  groupId: IdSchema.optional(),
  dayCount: z.int().min(1).max(MAX_PLAN_DAYS).optional(),
  theoryDurationMin: DurationMinSchema.optional(),
  dayLengthMin: planDurationsShape.dayLengthMin.optional(),
  maxTheoryBlockMin: planDurationsShape.maxTheoryBlockMin.optional(),
  breakEveryMin: planDurationsShape.breakEveryMin.optional(),
  imposedActivities: uniqueArray(ActivityCodeSchema).optional(),
});
export type LessonPlanRequest = z.infer<typeof LessonPlanRequestSchema>;

/** The answer of `POST /lesson-plans`: the plan saved waiting for validation, and its errors. */
export interface CreatedLessonPlan {
  generationId: string;
  proposal: LessonPlanProposal;
  /** The settings applied, to show and change them (CA3). */
  settings: LessonPlanSettings;
  /** `{ rule, location }` only: the front writes the message, without any text of the LLM. */
  remainingErrors: RemainingError[];
}
