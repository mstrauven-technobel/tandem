// Teaching method card (ADR-0004): one card = one indexed chunk.
// Closed values filter the search; free text is what gets embedded and shown.
import { z } from 'zod';
import { DurationMinSchema, LowMediumHighSchema, TextSchema, uniqueArray } from './common.js';

const MinMaxSchema = z
  .strictObject({ min: z.int().positive(), max: z.int().positive() })
  .refine((range) => range.min <= range.max, { error: 'min must not exceed max', path: ['min'] });

const StepSchema = z.strictObject({
  description: TextSchema,
  durationMin: DurationMinSchema,
});

export const TeachingMethodGoalSchema = z.enum([
  'INTRODUCE_NOTION',
  'PRACTICE',
  'REVIEW',
  'ENGAGE_PASSIVE_GROUP',
]);
export type TeachingMethodGoal = z.infer<typeof TeachingMethodGoalSchema>;

export const TeachingMethodCodeSchema = z
  .string()
  .max(40)
  .regex(/^[A-Z]+(_[A-Z]+)*$/, { error: 'Expected a code like ROLE_PLAY' });

export const TeachingMethodSchema = z.strictObject({
  code: TeachingMethodCodeSchema,
  name: TextSchema,
  principle: TextSchema,
  goals: uniqueArray(TeachingMethodGoalSchema).min(1),
  suitedFor: z.strictObject({
    participation: uniqueArray(LowMediumHighSchema).min(1),
    groupSize: MinMaxSchema,
    heterogeneity: uniqueArray(LowMediumHighSchema).min(1),
  }),
  steps: z.array(StepSchema).min(1),
  typicalDurationMin: MinMaxSchema,
  materials: z.array(TextSchema),
  variants: z.array(TextSchema),
  /** For a trainer who has never run the method (comfort "to discover", CA14). */
  guidedVersion: z.strictObject({
    steps: z.array(StepSchema).min(1),
    pitfalls: z.array(TextSchema),
  }),
  /**
   * Every card cites where the method comes from (OWASP LLM09).
   * http(s) only: the url is shown as a link, so `javascript:` or `file:` must be refused.
   */
  source: z.strictObject({ reference: TextSchema, url: z.httpUrl().optional() }),
});
export type TeachingMethod = z.infer<typeof TeachingMethodSchema>;
