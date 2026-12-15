// What every generation shares, whatever its kind (ADR-0006): its kind, its status, what is kept
// of its validation, and the notes of the LLM judge.
import { z } from 'zod';
import { TextSchema } from './common.js';

/** What a stored generation is (`generations.kind`). */
export const GenerationKindSchema = z.enum(['TEACHING_METHOD', 'LESSON_PLAN', 'COURSE_MATERIAL']);
export type GenerationKind = z.infer<typeof GenerationKindSchema>;

/** Only an APPROVED generation can be exported; a REJECTED one is never served by the cache. */
export const GenerationStatusSchema = z.enum(['PENDING_VALIDATION', 'APPROVED', 'REJECTED']);
export type GenerationStatus = z.infer<typeof GenerationStatusSchema>;

/**
 * Closed codes of the deterministic rules: those of the lesson plan, the source check common to
 * every kind, then those of the teaching method. Each new kind of generation adds its own.
 */
export const GenerationViolationRuleSchema = z.enum([
  'INVALID_DURATION',
  'DAY_NUMBERING',
  'THEORY_TOTAL',
  'STORYLINE_MISSING',
  // Three codes rather than one STORYLINE_INVALID: once stored as `{ rule, location }`, the
  // interface must still be able to tell an empty context from a hook on a missing day.
  'STORYLINE_CONTEXT_EMPTY',
  'STORYLINE_HOOK_UNKNOWN_DAY',
  'STORYLINE_HOOK_EMPTY',
  'THEORY_BLOCK_TOO_LONG',
  'THEORY_WITHOUT_PRACTICE',
  'BREAK_MISSING',
  'RECAP_BEFORE_NOTION',
  'IMPOSED_ACTIVITY_MISSING',
  'DAY_TOO_LONG',
  // Lesson plan, ADR-0012.
  'DAY_COUNT',
  'THEORY_SOURCE_MISSING',
  // Every kind of generation: a cited source must be one of the excerpts given to the LLM.
  'UNKNOWN_SOURCE',
  // Teaching method (n° 13).
  'METHOD_EXCLUDED',
  'METHOD_NOT_PROVIDED',
  'TOTAL_DURATION_MISMATCH',
  'CONTENT_MISSING',
  'SECTION_SOURCE_MISSING',
  'JUSTIFICATION_SOURCE_MISSING',
  // Exercises by level, teaching method and course material chapters (n° 25).
  'EXERCISE_LEVEL_MISSING',
  'EXERCISE_BONUS_MISSING',
  // An exercise with an empty statement or solution.
  'EXERCISE_INVALID',
  'EXERCISE_TOO_MANY',
  // A diagram of a section or an exercise that cannot be drawn safely (ADR-0016).
  'DIAGRAM_INVALID',
]);
export type GenerationViolationRule = z.infer<typeof GenerationViolationRuleSchema>;

const PositionSchema = z.int().positive();

/**
 * Where a rule is violated, in positions counted from 1. Numbers only: no text written by the LLM
 * (a block title, say) can reach the database through it. Empty when no position applies: a rule
 * about the whole generation (THEORY_TOTAL), or a hook on a day the plan does not have.
 */
export const ViolationLocationSchema = z.strictObject({
  day: PositionSchema.optional(),
  block: PositionSchema.optional(),
  section: PositionSchema.optional(),
  exercise: PositionSchema.optional(),
  /** A step of the teaching method's sequence (n° 13). */
  step: PositionSchema.optional(),
});
export type ViolationLocation = z.infer<typeof ViolationLocationSchema>;

/**
 * A violation left after the last correction, as stored in `generations.remaining_errors`: the
 * message sent to the LLM is not kept, the interface rebuilds it from the rule and the location.
 */
export const RemainingErrorSchema = z.strictObject({
  rule: GenerationViolationRuleSchema,
  location: ViolationLocationSchema,
});
export type RemainingError = z.infer<typeof RemainingErrorSchema>;

/** What the judge may point out: a closed list, so that its notes can be sorted and counted. */
export const ReviewCriterionSchema = z.enum([
  'UNSUPPORTED_CLAIM',
  'CONTRADICTS_SOURCE',
  'UNCLEAR_LANGUAGE',
  'WRONG_AUDIENCE',
]);
export type ReviewCriterion = z.infer<typeof ReviewCriterionSchema>;

/** Bounds on what the judge writes (OWASP LLM10): its notes are stored and shown. */
const REVIEW_LOCATION_MAX_LENGTH = 200;
const REVIEW_EXPLANATION_MAX_LENGTH = 1000;

/**
 * A note of the LLM judge: advice for the trainer, never blocking. Location and explanation are
 * text written by the LLM, so they are always escaped when shown (OWASP LLM05).
 */
export const ReviewNoteSchema = z.strictObject({
  criterion: ReviewCriterionSchema,
  location: TextSchema.max(REVIEW_LOCATION_MAX_LENGTH),
  explanation: TextSchema.max(REVIEW_EXPLANATION_MAX_LENGTH),
});
export type ReviewNote = z.infer<typeof ReviewNoteSchema>;

/**
 * Where a generation takes its content from (ADR-0010, same form for every kind): a section of a
 * course material version, or a page of an imported document. Shape only: an identifier the LLM
 * made up is not a Zod error but an `UNKNOWN_SOURCE` violation, which the correction loop fixes.
 */
export const GenerationMaterialSourceSchema = z.strictObject({
  kind: z.literal('MATERIAL'),
  materialId: z.string(),
  version: z.number(),
  sectionId: z.string(),
});
export const GenerationDocumentSourceSchema = z.strictObject({
  kind: z.literal('DOCUMENT'),
  documentId: z.string(),
  page: z.number(),
});
export const GenerationSourceSchema = z.discriminatedUnion('kind', [
  GenerationMaterialSourceSchema,
  GenerationDocumentSourceSchema,
]);
export type GenerationSource = z.infer<typeof GenerationSourceSchema>;

/** The answer of `POST /generations/:generationId/approve`: the generation is now frozen. */
export interface ApprovedGeneration {
  generationId: string;
  status: 'APPROVED';
  /** ISO 8601, as JSON carries a date. */
  validatedAt: string;
}
