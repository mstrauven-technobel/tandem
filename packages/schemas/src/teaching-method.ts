// Teaching method card (ADR-0004): one card = one indexed chunk.
// Closed values filter the search; free text is what gets embedded and shown.
import { z } from 'zod';
import { DurationMinSchema, LowMediumHighSchema, TextSchema, uniqueArray } from './common.js';

const MinMaxSchema = z
  .strictObject({ min: z.int().positive(), max: z.int().positive() })
  .refine((range) => range.min <= range.max, { error: 'min must not exceed max', path: ['min'] });

/**
 * Bounds on everything a card sends to the LLM (OWASP LLM10): the whole card goes into the prompt,
 * not only its embedded text. Generous for hand-written cards (the longest is far below), strict
 * enough for a card imported later.
 */
const NAME_MAX_LENGTH = 80;
const PRINCIPLE_MAX_LENGTH = 600;
const ITEM_MAX_LENGTH = 200;
const REFERENCE_MAX_LENGTH = 300;
const MAX_STEPS = 10;
const MAX_ITEMS = 8;

const ItemSchema = TextSchema.max(ITEM_MAX_LENGTH);

const StepSchema = z.strictObject({
  description: ItemSchema,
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

/** A method of the catalogue as the preferences screen lists it: its code and its name. */
export const TeachingMethodSummarySchema = z.strictObject({
  code: TeachingMethodCodeSchema,
  name: TextSchema.max(NAME_MAX_LENGTH),
});
export type TeachingMethodSummary = z.infer<typeof TeachingMethodSummarySchema>;

export const TeachingMethodSchema = z.strictObject({
  code: TeachingMethodCodeSchema,
  name: TextSchema.max(NAME_MAX_LENGTH),
  principle: TextSchema.max(PRINCIPLE_MAX_LENGTH),
  goals: uniqueArray(TeachingMethodGoalSchema).min(1),
  suitedFor: z.strictObject({
    participation: uniqueArray(LowMediumHighSchema).min(1),
    groupSize: MinMaxSchema,
    heterogeneity: uniqueArray(LowMediumHighSchema).min(1),
  }),
  steps: z.array(StepSchema).min(1).max(MAX_STEPS),
  typicalDurationMin: MinMaxSchema,
  materials: z.array(ItemSchema).max(MAX_ITEMS),
  variants: z.array(ItemSchema).max(MAX_ITEMS),
  /** For a trainer who has never run the method (comfort "to discover", CA14). */
  guidedVersion: z.strictObject({
    steps: z.array(StepSchema).min(1).max(MAX_STEPS),
    pitfalls: z.array(ItemSchema).max(MAX_ITEMS),
  }),
  /**
   * Every card cites where the method comes from (OWASP LLM09).
   * http(s) only: the url is shown as a link, so `javascript:` or `file:` must be refused.
   */
  source: z.strictObject({
    reference: TextSchema.max(REFERENCE_MAX_LENGTH),
    url: z.httpUrl().optional(),
  }),
});
export type TeachingMethod = z.infer<typeof TeachingMethodSchema>;
