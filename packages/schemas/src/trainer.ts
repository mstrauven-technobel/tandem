// Trainer profile, V1. No CV, no seniority. Email and organization arrive with SSO in V3.
import { z } from 'zod';
import { hasDuplicates, IdSchema, TextSchema, TrainingCodeSchema, uniqueArray } from './common.js';
import { checkPlanDurations, planDurationsShape } from './lesson-plan.js';
import { TeachingMethodCodeSchema } from './teaching-method.js';

/** Self-assessment: visible to the trainer only, so that it cannot be used to evaluate them. */
export const MethodComfortLevelSchema = z.enum(['COMFORTABLE', 'TO_DISCOVER']);
export type MethodComfortLevel = z.infer<typeof MethodComfortLevelSchema>;

/**
 * Always a closed value: free text could name a learner or a colleague. Some reasons
 * (NOT_COMFORTABLE, BAD_EXPERIENCE) reveal the comfort level: same visibility rule.
 */
export const MethodExclusionReasonSchema = z.enum([
  'NOT_SUITED_TO_SUBJECT',
  'NOT_SUITED_TO_GROUP',
  'NOT_COMFORTABLE',
  'TOO_LONG',
  'TOO_COMPLEX_TO_SET_UP',
  'MATERIAL_UNAVAILABLE',
  'ROOM_NOT_SUITABLE',
  'REMOTE_INCOMPATIBLE',
  'BAD_EXPERIENCE',
  'OTHER',
]);
export type MethodExclusionReason = z.infer<typeof MethodExclusionReasonSchema>;

/** Default durations of the trainer's plans, overridden by a request. */
export const TrainerPreferencesSchema = z
  .strictObject(planDurationsShape)
  .superRefine(checkPlanDurations);
export type TrainerPreferences = z.infer<typeof TrainerPreferencesSchema>;

export const MethodComfortSchema = z.strictObject({
  methodCode: TeachingMethodCodeSchema,
  level: MethodComfortLevelSchema,
});
export type MethodComfort = z.infer<typeof MethodComfortSchema>;

export const MethodExclusionSchema = z.strictObject({
  methodCode: TeachingMethodCodeSchema,
  reason: MethodExclusionReasonSchema.optional(),
});
export type MethodExclusion = z.infer<typeof MethodExclusionSchema>;

/** Bounded: a list of thousands of codes would only inflate the prompt (OWASP LLM10). */
const MAX_METHODS = 50;

/**
 * The current trainer (session, ADR-0009), also a trainer to pick before a session opens: id and
 * name only.
 */
export const TrainerIdentitySchema = z.strictObject({
  trainerId: IdSchema,
  /** Fictitious in V1. Personal data: never sent to the LLM. */
  displayName: TextSchema.max(80),
});
export type TrainerIdentity = z.infer<typeof TrainerIdentitySchema>;

const trainerSummaryFields = {
  ...TrainerIdentitySchema.shape,
  trainings: uniqueArray(TrainingCodeSchema).min(1),
};

/** What the trainer sets themself (CA13): plan durations, comfort per method, excluded methods. */
const preferenceFields = {
  planPreferences: TrainerPreferencesSchema,
  methodComfort: z.array(MethodComfortSchema).max(MAX_METHODS),
  excludedMethods: z.array(MethodExclusionSchema).max(MAX_METHODS),
};

/** The method lists hold one entry per method, and a method is either excluded or rated. */
function checkMethodLists(
  {
    methodComfort,
    excludedMethods,
  }: { methodComfort: MethodComfort[]; excludedMethods: MethodExclusion[] },
  ctx: z.RefinementCtx,
): void {
  const comfortCodes = methodComfort.map((comfort) => comfort.methodCode);
  const excludedCodes = excludedMethods.map((excluded) => excluded.methodCode);

  if (hasDuplicates(comfortCodes)) {
    ctx.addIssue({ code: 'custom', message: 'Duplicate method', path: ['methodComfort'] });
  }
  if (hasDuplicates(excludedCodes)) {
    ctx.addIssue({ code: 'custom', message: 'Duplicate method', path: ['excludedMethods'] });
  }
  // An excluded method is never proposed: a comfort level for it would be meaningless.
  excludedCodes.forEach((code, index) => {
    if (comfortCodes.includes(code)) {
      ctx.addIssue({
        code: 'custom',
        message: `${code} is both excluded and given a comfort level`,
        path: ['excludedMethods', index, 'methodCode'],
      });
    }
  });
}

export const TrainerSchema = z
  .strictObject({ ...trainerSummaryFields, ...preferenceFields })
  .superRefine(checkMethodLists);
export type Trainer = z.infer<typeof TrainerSchema>;

/**
 * What the trainer sends to change their preferences (CA13): all of them at once, replacing the
 * previous ones. A method in neither list goes back to "not set".
 */
export const TrainerPreferencesUpdateSchema = z
  .strictObject(preferenceFields)
  .superRefine(checkMethodLists);
export type TrainerPreferencesUpdate = z.infer<typeof TrainerPreferencesUpdateSchema>;

// Views. Each reader gets an allow-list of fields: a field added later to `Trainer` reaches
// nobody by default.

/** What a pedagogical manager sees: no comfort level, no excluded method (they reveal it). */
export const TrainerSummarySchema = z.strictObject(trainerSummaryFields);
export type TrainerSummary = z.infer<typeof TrainerSummarySchema>;

export function toTrainerSummary(trainer: Trainer): TrainerSummary {
  const { trainerId, displayName, trainings } = trainer;
  return { trainerId, displayName, trainings };
}

/** What a prompt may contain about a trainer: no id, no name (OWASP LLM02). */
export type TrainerPromptContext = Pick<
  Trainer,
  'trainings' | 'planPreferences' | 'methodComfort' | 'excludedMethods'
>;

export function toTrainerPromptContext(trainer: Trainer): TrainerPromptContext {
  const { trainings, planPreferences, methodComfort, excludedMethods } = trainer;
  return { trainings, planPreferences, methodComfort, excludedMethods };
}
