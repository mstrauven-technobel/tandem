// The trainer's generations read again (n° 26): the list of the home page, and one generation to
// show, validate, edit or print after a reload. Answers of the API only, so no Zod schema.
import type { GenerationKind, GenerationStatus } from './generation.js';
import type { CreatedLessonPlan } from './lesson-plan.js';
import type { CreatedTeachingMethod } from './teaching-method-proposal.js';

/** What every generation read again carries, whatever its kind. */
interface GenerationHeader {
  generationId: string;
  status: GenerationStatus;
  trainingCode: string;
  notion: string;
  /** Null without a group, or once the group is purged. The front labels it from its groups. */
  groupId: string | null;
  /** ISO 8601, as JSON carries a date. */
  createdAt: string;
  validatedAt: string | null;
}

/** A row of `GET /generations`: no content, only what the list shows and sorts. */
export interface GenerationSummary extends GenerationHeader {
  kind: GenerationKind;
  remainingErrorCount: number;
}

/** The answer of `GET /generations/:generationId`: the same body as when it was created. */
export type GenerationDetail =
  | (GenerationHeader & { kind: 'LESSON_PLAN'; lessonPlan: CreatedLessonPlan })
  | (GenerationHeader & { kind: 'TEACHING_METHOD'; teachingMethod: CreatedTeachingMethod });
