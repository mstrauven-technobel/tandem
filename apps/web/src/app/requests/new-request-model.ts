import {
  LESSON_PLAN_DEFAULTS,
  LessonPlanRequestSchema,
  type TrainingCode,
  TeachingMethodRequestSchema,
} from '@tandem/schemas';
import type { ActivityCode } from '@tandem/schemas/activities';

/** What the trainer prepares. A course material (n° 21 and later) is not offered yet. */
export type RequestKind = 'TEACHING_METHOD' | 'LESSON_PLAN';

/**
 * One model for every kind: each kind reads its own fields. No null in a signal form model: ''
 * means "not chosen" (no group: a standard card or plan).
 */
export interface NewRequestModel {
  kind: RequestKind | '';
  trainingCode: TrainingCode | '';
  notion: string;
  groupId: string;
  /** Teaching method: the length of the session. */
  durationMin: number;
  /** Teaching method: exercises by level (CA31), on the competency chosen ('' = not chosen). */
  withExercises: boolean;
  competencyCode: string;
  /** Teaching method: an imported PDF of the training, whose excerpts are added ('' = none). */
  referenceDocumentId: string;
  // Lesson plan.
  dayCount: number;
  theoryDurationMin: number;
  /** The three durations of the preferences, sent only when changed for this request. */
  dayLengthMin: number;
  maxTheoryBlockMin: number;
  breakEveryMin: number;
  imposedActivities: ActivityCode[];
}

/** The theory the API gives a plan without one: so much per day (CA3). */
export function defaultTheoryMin(dayCount: number): number {
  return LESSON_PLAN_DEFAULTS.theoryMinPerDay * dayCount;
}

export function emptyRequest(): NewRequestModel {
  return {
    kind: '',
    trainingCode: '',
    notion: '',
    groupId: '',
    durationMin: 30,
    withExercises: false,
    competencyCode: '',
    referenceDocumentId: '',
    dayCount: LESSON_PLAN_DEFAULTS.dayCount,
    theoryDurationMin: defaultTheoryMin(LESSON_PLAN_DEFAULTS.dayCount),
    // Copied from the preferences when the trainer changes them for this request.
    dayLengthMin: 0,
    maxTheoryBlockMin: 0,
    breakEveryMin: 0,
    imposedActivities: [],
  };
}

/** The fields every kind shares, the group left out when there is none. */
function context({ trainingCode, notion, groupId }: NewRequestModel) {
  return { trainingCode, notion: notion.trim(), ...(groupId === '' ? {} : { groupId }) };
}

/** Checked by the API's own schema: a wrong request never leaves the screen. */
export function toTeachingMethodRequest(model: NewRequestModel) {
  const { durationMin, withExercises, competencyCode, referenceDocumentId } = model;
  return TeachingMethodRequestSchema.safeParse({
    ...context(model),
    durationMin,
    ...(referenceDocumentId === '' ? {} : { referenceDocumentId }),
    // The competency only with the exercises: the API refuses it alone.
    ...(withExercises ? { withExercises, competencyCode } : {}),
  });
}

/**
 * Without `ownDurations`, the durations are left out: the API takes those of the preferences
 * (defaults < preferences < request, CA3), as they are when the plan is generated.
 */
export function toLessonPlanRequest(model: NewRequestModel, ownDurations: boolean) {
  const { dayCount, theoryDurationMin, imposedActivities } = model;
  const { dayLengthMin, maxTheoryBlockMin, breakEveryMin } = model;
  return LessonPlanRequestSchema.safeParse({
    ...context(model),
    dayCount,
    theoryDurationMin,
    ...(ownDurations ? { dayLengthMin, maxTheoryBlockMin, breakEveryMin } : {}),
    imposedActivities,
  });
}
