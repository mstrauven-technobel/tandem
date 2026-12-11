import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  applyWhen,
  form,
  FormField,
  max,
  maxLength,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import type { StepperSelectionEvent } from '@angular/cdk/stepper';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatStepperModule } from '@angular/material/stepper';
import type { CreatedLessonPlan, CreatedTeachingMethod, LearnerGroup } from '@tandem/schemas';
import { type ActivityCode, ACTIVITY_LABELS } from '@tandem/schemas/activities';
import {
  MAX_PLAN_DAYS,
  MAX_TEACHING_METHOD_DURATION_MIN,
  NOTION_MAX_LENGTH,
} from '@tandem/schemas/limits';
import { GenerationReview } from '../generations/generation-review';
import { LessonPlanApi } from '../lesson-plan/lesson-plan-api';
import { LessonPlanEditor } from '../lesson-plan/lesson-plan-editor';
import { LessonPlanPreview } from '../lesson-plan/lesson-plan-preview';
import { PreferencesApi } from '../preferences/preferences-api';
import { apiErrorMessage } from '../shared/api-error-message';
import { formatMinutes } from '../shared/durations';
import { Icon } from '../shared/icon';
import { planDurationRules } from '../shared/plan-duration-rules';
import { TrainingSelect } from '../shared/training-select';
import { TeachingMethodApi } from '../teaching-method/teaching-method-api';
import { TeachingMethodPreview } from '../teaching-method/teaching-method-preview';
import {
  defaultTheoryMin,
  emptyRequest,
  type NewRequestModel,
  type RequestKind,
  toLessonPlanRequest,
  toTeachingMethodRequest,
} from './new-request-model';

const wholeNumber = (value: number) =>
  Number.isInteger(value) ? undefined : { kind: 'notInteger' };

const KIND_LABELS: Record<RequestKind, string> = {
  TEACHING_METHOD: 'Fiche méthode',
  LESSON_PLAN: 'Plan de cours',
};

/** The last answer, with its kind: each has its own preview. */
type Created =
  | { kind: 'TEACHING_METHOD'; result: CreatedTeachingMethod }
  | { kind: 'LESSON_PLAN'; result: CreatedLessonPlan };

/**
 * A new request in steps (CA1, CA2, CA3): what to prepare, for which notion and group, the settings
 * of a plan prefilled by the trainer's preferences, then a summary to generate from. The limits
 * come from @tandem/schemas, as for the API: never a copy. Comfort only: the API validates the
 * request again with its Zod schema (A03).
 */
@Component({
  selector: 'app-new-request',
  imports: [
    DatePipe,
    FormField,
    GenerationReview,
    Icon,
    LessonPlanEditor,
    LessonPlanPreview,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatStepperModule,
    TeachingMethodPreview,
    TrainingSelect,
  ],
  templateUrl: './new-request.html',
  styleUrl: './new-request.scss',
})
export class NewRequest {
  private readonly teachingMethodApi = inject(TeachingMethodApi);
  private readonly lessonPlanApi = inject(LessonPlanApi);
  private readonly preferencesApi = inject(PreferencesApi);

  protected readonly notionMaxLength = NOTION_MAX_LENGTH;
  protected readonly maxDurationMin = MAX_TEACHING_METHOD_DURATION_MIN;
  protected readonly maxPlanDays = MAX_PLAN_DAYS;
  protected readonly activityOptions = Object.entries(ACTIVITY_LABELS) as [ActivityCode, string][];
  protected readonly activityLabels = ACTIVITY_LABELS;
  protected readonly formatMinutes = formatMinutes;
  protected readonly apiErrorMessage = apiErrorMessage;

  /** The trainer's preferences: shown as the constraints of a plan, and copied to change them. */
  protected readonly preferences = rxResource({
    stream: () => this.preferencesApi.me(),
  });
  /** Whether the durations of the preferences are changed for this request only. */
  protected readonly ownDurations = signal(false);

  protected readonly model = signal<NewRequestModel>(emptyRequest());
  /** The day a plan's theory must fit in: the one of this request, or of the preferences. */
  private readonly dayLengthMin = computed(() => {
    if (this.ownDurations()) return this.model().dayLengthMin;
    return this.preferences.hasValue()
      ? this.preferences.value().planPreferences.dayLengthMin
      : undefined;
  });
  protected readonly maxTheoryMin = computed(() => {
    const dayLength = this.dayLengthMin();
    return dayLength === undefined ? undefined : dayLength * this.model().dayCount;
  });

  protected readonly requestForm = form(this.model, (path) => {
    required(path.kind);
    required(path.trainingCode);
    required(path.notion);
    validate(path.notion, ({ value }) => (value().trim() === '' ? { kind: 'blank' } : undefined));
    maxLength(path.notion, NOTION_MAX_LENGTH);
    applyWhen(
      path,
      ({ value }) => value().kind === 'TEACHING_METHOD',
      (method) => {
        min(method.durationMin, 1);
        max(method.durationMin, MAX_TEACHING_METHOD_DURATION_MIN);
        validate(method.durationMin, ({ value }) => wholeNumber(value()));
      },
    );
    applyWhen(
      path,
      ({ value }) => value().kind === 'LESSON_PLAN',
      (plan) => {
        min(plan.dayCount, 1);
        max(plan.dayCount, MAX_PLAN_DAYS);
        validate(plan.dayCount, ({ value }) => wholeNumber(value()));
        min(plan.theoryDurationMin, 1);
        validate(plan.theoryDurationMin, ({ value }) => wholeNumber(value()));
        // Otherwise the API refuses the request (400): the theory must fit in the days together.
        validate(plan.theoryDurationMin, ({ value }) => {
          const maxTheory = this.maxTheoryMin();
          return maxTheory !== undefined && value() > maxTheory
            ? { kind: 'longerThanDays' }
            : undefined;
        });
      },
    );
    applyWhen(path, () => this.ownDurations(), planDurationRules);
  });

  // Step completion, for the linear stepper: one cannot skip a step that is not right.
  protected readonly contextComplete = computed(() => {
    const fields = this.requestForm;
    return fields.trainingCode().valid() && fields.notion().valid() && fields.durationMin().valid();
  });
  /**
   * Prefilled, the settings are right before the trainer sees them: the step is shown done only
   * once visited, not ticked ahead.
   */
  protected readonly settingsLabel = 'Paramètres';
  protected readonly settingsSeen = signal(false);
  protected readonly settingsComplete = computed(() => {
    const fields = this.requestForm;
    return [
      fields.dayCount,
      fields.theoryDurationMin,
      fields.dayLengthMin,
      fields.maxTheoryBlockMin,
      fields.breakEveryMin,
    ].every((field) => field().valid());
  });

  private readonly groups = signal<readonly LearnerGroup[]>([]);
  /** Only the groups of the chosen training: the API refuses the others (GROUP_NOT_FOUND). */
  protected readonly trainingGroups = computed(() =>
    this.groups().filter(({ profile }) => profile.trainingCode === this.model().trainingCode),
  );
  protected readonly chosenGroup = computed(() =>
    this.trainingGroups().find(({ profile }) => profile.groupId === this.model().groupId),
  );
  protected readonly kindLabel = computed(() => {
    const kind = this.model().kind;
    return kind === '' ? '' : KIND_LABELS[kind];
  });
  protected readonly chosenActivities = computed(
    () =>
      this.model()
        .imposedActivities.map((code) => ACTIVITY_LABELS[code])
        .join(', ') || 'aucune',
  );

  protected readonly generating = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly created = signal<Created | undefined>(undefined);
  /** Both start again with each answer: a new or edited plan is shown, waiting for validation. */
  protected readonly editing = linkedSignal({ source: this.created, computation: () => false });
  protected readonly approved = linkedSignal({ source: this.created, computation: () => false });

  constructor() {
    // The prefilled theory follows the day count, as the API's default would (150 min a day), until
    // the trainer types their own: then it is theirs.
    effect(() => {
      const { dayCount, theoryDurationMin } = this.model();
      if (!Number.isInteger(dayCount) || dayCount < 1 || dayCount > MAX_PLAN_DAYS) return;
      if (untracked(() => this.requestForm.theoryDurationMin().dirty())) return;
      const theory = defaultTheoryMin(dayCount);
      if (theory !== theoryDurationMin) {
        this.model.update((model) => ({ ...model, theoryDurationMin: theory }));
      }
    });

    const destroyRef = inject(DestroyRef);
    this.teachingMethodApi
      .myGroups()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (groups) => this.groups.set(groups),
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
      });
  }

  protected stepShown({ selectedStep }: StepperSelectionEvent): void {
    if (selectedStep.label === this.settingsLabel) this.settingsSeen.set(true);
  }

  /** Starts from the preferences: the trainer changes what this request needs. */
  protected changeDurations(): void {
    if (!this.preferences.hasValue()) return;
    const { planPreferences } = this.preferences.value();
    this.model.update((model) => ({ ...model, ...planPreferences }));
    this.ownDurations.set(true);
  }

  protected restorePreferences(): void {
    this.ownDurations.set(false);
  }

  protected chooseActivities(codes: ActivityCode[]): void {
    this.model.update((model) => ({ ...model, imposedActivities: codes }));
  }

  protected generate(): void {
    void submit(this.requestForm, async () => {
      const model = this.model();
      this.generating.set(true);
      this.errorMessage.set('');
      this.created.set(undefined);
      try {
        this.created.set(await this.send(model));
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.generating.set(false);
      }
    });
  }

  /** The edited plan replaces the shown one, with the errors the API found again. */
  protected planEdited(result: CreatedLessonPlan): void {
    this.created.set({ kind: 'LESSON_PLAN', result });
  }

  /** `undefined` only for a request the form already refuses: this narrows the type. */
  private async send(model: NewRequestModel): Promise<Created | undefined> {
    if (model.kind === 'TEACHING_METHOD') {
      const request = toTeachingMethodRequest(model);
      if (!request.success) return undefined;
      return { kind: model.kind, result: await this.teachingMethodApi.create(request.data) };
    }
    if (model.kind === 'LESSON_PLAN') {
      const request = toLessonPlanRequest(model, this.ownDurations());
      if (!request.success) return undefined;
      return { kind: model.kind, result: await this.lessonPlanApi.create(request.data) };
    }
    return undefined;
  }
}
