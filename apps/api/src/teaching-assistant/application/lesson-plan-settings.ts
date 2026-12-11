// The settings of a plan, completed in order: defaults < trainer preferences < request (ADR-0012,
// recap "Hiérarchie des paramètres"). Pure: tested without database.
import {
  LESSON_PLAN_DEFAULTS,
  LessonPlanSettingsSchema,
  type LessonPlanRequest,
  type LessonPlanSettings,
  type TrainerPreferences,
} from '@tandem/schemas';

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
    imposedActivities: request.imposedActivities ?? [],
  });
  return result.success ? result.data : null;
}
