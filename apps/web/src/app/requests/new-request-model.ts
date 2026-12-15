import {
  applyWhen,
  max,
  maxLength,
  min,
  required,
  type SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import {
  type GenerationKind,
  LESSON_PLAN_DEFAULTS,
  LessonPlanRequestSchema,
  type TrainingCode,
  TeachingMethodRequestSchema,
} from '@tandem/schemas';
import { type ActivityCode, ACTIVITY_LABELS } from '@tandem/schemas/activities';
import {
  MAX_PLAN_DAYS,
  MAX_TEACHING_METHOD_DURATION_MIN,
  NOTION_MAX_LENGTH,
  NOTION_MIN_LENGTH,
} from '@tandem/schemas/limits';
import {
  GENERATION_KIND_DESCRIPTIONS,
  GENERATION_KIND_LABELS,
} from '../generations/generation-labels';
import { integer } from '../shared/integer';
import { planDurationRules } from '../shared/plan-duration-rules';

/** What the trainer prepares. A course material (n° 21 and later) is not offered yet. */
export type RequestKind = Exclude<GenerationKind, 'COURSE_MATERIAL'>;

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
  /** Teaching method: exercises on the notion, levels 0 to 3 and a bonus (CA31). */
  withExercises: boolean;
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

/** A teaching method's session until the trainer says otherwise: a choice of the front. */
const DEFAULT_SESSION_DURATION_MIN = 30;

export function emptyRequest(): NewRequestModel {
  return {
    kind: '',
    trainingCode: '',
    notion: '',
    groupId: '',
    durationMin: DEFAULT_SESSION_DURATION_MIN,
    withExercises: false,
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

/** What the rules read from the page: they change while the trainer fills the form. */
export interface RequestRuleContext {
  /** The most theory the days can hold; `undefined` until the preferences are loaded. */
  maxTheoryMin: () => number | undefined;
  /** Whether the durations of the preferences are changed for this request only. */
  ownDurations: () => boolean;
}

/**
 * The rules of the form, the same limits as the API's schema (from @tandem/schemas): comfort only,
 * the API checks the request again (A03). Each kind checks only its own fields.
 */
export function newRequestRules({ maxTheoryMin, ownDurations }: RequestRuleContext) {
  return (path: SchemaPathTree<NewRequestModel>): void => {
    required(path.kind);
    required(path.trainingCode);
    required(path.notion);
    // Counted without the spaces around, as the API trims the notion before checking it.
    validate(path.notion, ({ value }) =>
      value().trim().length < NOTION_MIN_LENGTH ? { kind: 'tooShort' } : undefined,
    );
    maxLength(path.notion, NOTION_MAX_LENGTH);
    applyWhen(
      path,
      ({ value }) => value().kind === 'TEACHING_METHOD',
      (method) => {
        min(method.durationMin, 1);
        max(method.durationMin, MAX_TEACHING_METHOD_DURATION_MIN);
        integer(method.durationMin);
      },
    );
    applyWhen(
      path,
      ({ value }) => value().kind === 'LESSON_PLAN',
      (plan) => {
        min(plan.dayCount, 1);
        max(plan.dayCount, MAX_PLAN_DAYS);
        integer(plan.dayCount);
        min(plan.theoryDurationMin, 1);
        integer(plan.theoryDurationMin);
        // Otherwise the API refuses the request (400): the theory must fit in the days together.
        validate(plan.theoryDurationMin, ({ value }) => {
          const maxTheory = maxTheoryMin();
          return maxTheory !== undefined && value() > maxTheory
            ? { kind: 'longerThanDays' }
            : undefined;
        });
      },
    );
    applyWhen(path, () => ownDurations(), planDurationRules);
  };
}

// The texts of the request: its kind, chosen above the form, and the summary before generating.

export function kindLabel(kind: RequestKind | ''): string {
  return kind === '' ? '' : (GENERATION_KIND_LABELS[kind] ?? '');
}

export function kindDescription(kind: RequestKind | ''): string {
  return kind === '' ? '' : (GENERATION_KIND_DESCRIPTIONS[kind] ?? '');
}

/** « Génération du plan… » or « de la fiche… ». */
export function generatingLabel(kind: RequestKind | ''): string {
  return kind === 'LESSON_PLAN' ? 'du plan' : 'de la fiche';
}

export function activitiesLabel(codes: readonly ActivityCode[]): string {
  return codes.map((code) => ACTIVITY_LABELS[code]).join(', ') || 'aucune';
}

/** The fields every kind shares, the group left out when there is none. */
function context({ trainingCode, notion, groupId }: NewRequestModel) {
  return { trainingCode, notion: notion.trim(), ...(groupId === '' ? {} : { groupId }) };
}

/** Checked by the API's own schema: a wrong request never leaves the screen. */
export function toTeachingMethodRequest(model: NewRequestModel) {
  const { durationMin, withExercises, referenceDocumentId } = model;
  return TeachingMethodRequestSchema.safeParse({
    ...context(model),
    durationMin,
    ...(referenceDocumentId === '' ? {} : { referenceDocumentId }),
    withExercises,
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
