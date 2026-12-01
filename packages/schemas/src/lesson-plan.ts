// Lesson plan proposed by the LLM, and the settings it must respect.
// Zod checks the SHAPE only. The business rules (durations above 0, days numbered 1, 2, 3…,
// theory total, breaks…) live in the domain (`validateLessonPlan`): a violation there goes back to
// the LLM as a precise correction request, which a Zod error message would not be.
import { z } from 'zod';
import { DurationMinSchema, uniqueArray } from './common.js';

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
});
export const PracticeBlockSchema = z.strictObject({ ...blockBase, kind: z.literal('PRACTICE') });
export const ActivityBlockSchema = z.strictObject({
  ...blockBase,
  kind: z.literal('ACTIVITY'),
  /** Matched against the imposed activities of the settings. */
  activityCode: z.string(),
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
  content: z.array(LessonDaySchema),
});
export type LessonPlanProposal = z.infer<typeof LessonPlanProposalSchema>;

/**
 * Settings come from the application (defaults < trainer preferences < request), not from the
 * LLM: here the values themselves are validated, because a wrong setting is a bug, not a
 * correction to send back.
 */
export const LessonPlanSettingsSchema = z.strictObject({
  /** Requested theory time. Practice, activities and breaks come on top of it. */
  theoryDurationMin: DurationMinSchema,
  dayLengthMin: DurationMinSchema,
  maxTheoryBlockMin: DurationMinSchema,
  /** Longest stretch without a break. */
  breakEveryMin: DurationMinSchema,
  imposedActivities: uniqueArray(z.string().trim().min(1)),
});
export type LessonPlanSettings = z.infer<typeof LessonPlanSettingsSchema>;
