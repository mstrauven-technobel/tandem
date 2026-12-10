// The settings of a plan, completed in order: defaults < trainer preferences < request (ADR-0012,
// recap "Hiérarchie des paramètres"). Pure: tested without database.
import {
  LessonPlanSettingsSchema,
  type LessonPlanRequest,
  type LessonPlanSettings,
  type TrainerPreferences,
} from '@tandem/schemas';

/**
 * What neither the trainer preferences nor the request give (CA3). A hypothesis to confirm with
 * trainers (ADR-0012): about a third of a 7-hour day in theory.
 */
export const LESSON_PLAN_DEFAULTS = {
  dayCount: 1,
  theoryMinPerDay: 150,
  imposedActivities: [],
} as const;

/**
 * `null` when the completed settings do not hold together, e.g. a theory block asked longer than
 * the day of the preferences: the trainer's request is refused (400), the LLM is never asked.
 */
export function completeLessonPlanSettings(
  request: LessonPlanRequest,
  preferences: TrainerPreferences,
): LessonPlanSettings | null {
  const dayCount = request.dayCount ?? LESSON_PLAN_DEFAULTS.dayCount;
  const result = LessonPlanSettingsSchema.safeParse({
    dayCount,
    // Computed on the final day count: 3 days ask for 3 days of theory.
    theoryDurationMin: request.theoryDurationMin ?? LESSON_PLAN_DEFAULTS.theoryMinPerDay * dayCount,
    dayLengthMin: request.dayLengthMin ?? preferences.dayLengthMin,
    maxTheoryBlockMin: request.maxTheoryBlockMin ?? preferences.maxTheoryBlockMin,
    breakEveryMin: request.breakEveryMin ?? preferences.breakEveryMin,
    imposedActivities: request.imposedActivities ?? [...LESSON_PLAN_DEFAULTS.imposedActivities],
  });
  return result.success ? result.data : null;
}
