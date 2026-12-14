// What a stored generation keeps next to its content, in its JSON columns: written here in an
// allow-list, read back here with Zod. They were written by this API, so a parse that fails is a
// bug, not a user error.
import {
  type LessonPlanRequest,
  type LessonPlanSettings,
  LessonPlanSettingsSchema,
  type RemainingError,
  RemainingErrorSchema,
  TextSchema,
  type TeachingMethodRequest,
  TrainingCodeSchema,
} from '@tandem/schemas';
import { z } from 'zod';

/**
 * The request of a card as stored, in an allow-list: never the group id. It lives in its own
 * column, which the purge of the group clears; a copy in this JSON would keep the link (data
 * preservation rules).
 */
export function toStoredTeachingMethodSettings({
  trainingCode,
  notion,
  durationMin,
  referenceDocumentId,
  withExercises,
  competencyCode,
}: TeachingMethodRequest) {
  return { trainingCode, notion, durationMin, referenceDocumentId, withExercises, competencyCode };
}

/** The request of a plan as stored: its training and notion, then its completed settings. */
export function toStoredLessonPlanSettings(
  { trainingCode, notion }: LessonPlanRequest,
  settings: LessonPlanSettings,
) {
  return { trainingCode, notion, ...settings };
}

/** Every kind stores the request's training and notion in `settings`, next to its own settings. */
const StoredRequestSchema = z.object({ trainingCode: TrainingCodeSchema, notion: TextSchema });

export function storedRequest(settings: unknown): { trainingCode: string; notion: string } {
  return StoredRequestSchema.parse(settings);
}

/** The settings of a plan, without the request's training and notion: they are not rule inputs. */
export function storedLessonPlanSettings(settings: unknown): LessonPlanSettings {
  const ruleSettings = Object.fromEntries(
    Object.entries(settings as Record<string, unknown>).filter(
      ([key]) => key !== 'trainingCode' && key !== 'notion',
    ),
  );
  return LessonPlanSettingsSchema.parse(ruleSettings);
}

export function storedRemainingErrors(remainingErrors: unknown): RemainingError[] {
  return z.array(RemainingErrorSchema).parse(remainingErrors);
}
