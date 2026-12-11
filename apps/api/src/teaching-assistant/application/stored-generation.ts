// What a stored generation keeps next to its content, read back with Zod: the JSON columns were
// written by this API, so a parse that fails is a bug, not a user error.
import {
  type LessonPlanSettings,
  LessonPlanSettingsSchema,
  type RemainingError,
  RemainingErrorSchema,
  TextSchema,
  TrainingCodeSchema,
} from '@tandem/schemas';
import { z } from 'zod';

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
