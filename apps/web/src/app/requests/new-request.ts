import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  type OnInit,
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
import { Router } from '@angular/router';
import { map, type Observable, type Subscription } from 'rxjs';
import { isCompetencyOfTraining, type LearnerGroup } from '@tandem/schemas';
import { type ActivityCode, ACTIVITY_LABELS } from '@tandem/schemas/activities';
import {
  MAX_PLAN_DAYS,
  MAX_TEACHING_METHOD_DURATION_MIN,
  NOTION_MAX_LENGTH,
  NOTION_MIN_LENGTH,
} from '@tandem/schemas/limits';
import { LearnerGroupApi } from '../learner-groups/learner-group-api';
import { LessonPlanApi } from '../lesson-plan/lesson-plan-api';
import { PreferencesApi } from '../preferences/preferences-api';
import { ReferenceDocumentApi } from '../reference-documents/reference-document-api';
import { apiErrorMessage } from '../shared/api-error-message';
import { formatMinutes } from '../shared/durations';
import { Icon } from '../shared/icon';
import { planDurationRules } from '../shared/plan-duration-rules';
import { TrainingSelect } from '../shared/training-select';
import { TeachingMethodApi } from '../teaching-method/teaching-method-api';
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

/**
 * A new request in steps (CA1, CA2, CA3): what to prepare, for which notion and group, the settings
 * of a plan prefilled by the trainer's preferences, then a summary to generate from. The limits
 * come from @tandem/schemas, as for the API: never a copy. Comfort only: the API validates the
 * request again with its Zod schema (A03). The generation then opens on its own page.
 */
@Component({
  selector: 'app-new-request',
  imports: [
    DatePipe,
    FormField,
    Icon,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatStepperModule,
    TrainingSelect,
  ],
  templateUrl: './new-request.html',
  styleUrl: './new-request.scss',
})
export class NewRequest implements OnInit {
  /** From the query `?kind=`: the card of the home page chooses the kind ahead. */
  readonly kind = input<string>();

  private readonly teachingMethodApi = inject(TeachingMethodApi);
  private readonly lessonPlanApi = inject(LessonPlanApi);
  private readonly preferencesApi = inject(PreferencesApi);
  private readonly learnerGroupApi = inject(LearnerGroupApi);
  private readonly referenceDocumentApi = inject(ReferenceDocumentApi);
  private readonly router = inject(Router);

  protected readonly notionMinLength = NOTION_MIN_LENGTH;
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
        validate(method.durationMin, ({ value }) => wholeNumber(value()));
        applyWhen(
          method,
          ({ value }) => value().withExercises,
          (exercises) => {
            required(exercises.competencyCode);
          },
        );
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
    return (
      fields.trainingCode().valid() &&
      fields.notion().valid() &&
      fields.durationMin().valid() &&
      fields.competencyCode().valid()
    );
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

  /** The framework of the chosen training, read only when the trainer asks for exercises. */
  private readonly framework = rxResource({
    params: () => {
      const { kind, trainingCode, withExercises } = this.model();
      return kind === 'TEACHING_METHOD' && withExercises && trainingCode !== ''
        ? trainingCode
        : undefined;
    },
    stream: ({ params }) => this.learnerGroupApi.competencies(params),
  });
  // `value()` throws while a resource is in error: read it through `hasValue()`.
  protected readonly competencies = computed(() =>
    this.framework.hasValue() ? this.framework.value() : [],
  );
  protected readonly frameworkError = computed(() => {
    const error = this.framework.error();
    return error === undefined ? '' : apiErrorMessage(error);
  });
  protected readonly chosenCompetency = computed(() =>
    this.competencies().find(({ code }) => code === this.model().competencyCode),
  );

  /** The imported PDF of the trainings the trainer teaches, read once. */
  private readonly documents = rxResource({ stream: () => this.referenceDocumentApi.list() });
  /** Only those of the chosen training: the API refuses the others (DOCUMENT_NOT_FOUND). */
  protected readonly trainingDocuments = computed(() =>
    this.documents.hasValue()
      ? this.documents
          .value()
          .filter(({ trainingCode }) => trainingCode === this.model().trainingCode)
      : [],
  );
  protected readonly documentsError = computed(() => {
    const error = this.documents.error();
    return error === undefined ? '' : apiErrorMessage(error);
  });
  protected readonly chosenDocument = computed(() =>
    this.trainingDocuments().find(
      ({ documentId }) => documentId === this.model().referenceDocumentId,
    ),
  );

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
  /** « Génération du plan… » or « de la fiche… ». */
  protected readonly generatingLabel = computed(() =>
    this.model().kind === 'LESSON_PLAN' ? 'du plan' : 'de la fiche',
  );
  protected readonly chosenActivities = computed(
    () =>
      this.model()
        .imposedActivities.map((code) => ACTIVITY_LABELS[code])
        .join(', ') || 'aucune',
  );

  /**
   * The form, then the generation running, then its failure: the last two take the form's place,
   * which stays in the page (hidden) so that its fields and its step are kept.
   */
  protected readonly phase = signal<'FORM' | 'GENERATING' | 'FAILED'>('FORM');
  protected readonly errorMessage = signal('');
  /** Only an error of loading the groups: shown with the form. */
  protected readonly groupsError = signal('');
  private generation?: Subscription;

  constructor() {
    // A competency of the previous training is not one of this one: chosen again. Written only
    // when it changes something: writing the model reruns this effect.
    effect(() => {
      const { trainingCode, competencyCode } = this.model();
      if (competencyCode !== '' && !isCompetencyOfTraining(competencyCode, trainingCode)) {
        this.model.update((model) => ({ ...model, competencyCode: '' }));
      }
    });
    // Likewise, a document of the previous training is not one of this one.
    effect(() => {
      const { referenceDocumentId } = this.model();
      if (referenceDocumentId !== '' && this.chosenDocument() === undefined) {
        this.model.update((model) => ({ ...model, referenceDocumentId: '' }));
      }
    });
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
    // Leaving the page cancels a generation still running, as « Annuler » does.
    destroyRef.onDestroy(() => this.generation?.unsubscribe());
    this.teachingMethodApi
      .myGroups()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (groups) => this.groups.set(groups),
        error: (error: unknown) => this.groupsError.set(apiErrorMessage(error)),
      });
  }

  ngOnInit(): void {
    const kind = this.kind();
    if (kind === 'TEACHING_METHOD' || kind === 'LESSON_PLAN') {
      this.model.update((model) => ({ ...model, kind }));
    }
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
    void submit(this.requestForm, () => {
      const generation = this.send(this.model());
      if (generation === undefined) return Promise.resolve();
      this.phase.set('GENERATING');
      this.errorMessage.set('');
      this.generation = generation.subscribe({
        next: (generationId) => void this.router.navigate(['/generations', generationId]),
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error));
          this.phase.set('FAILED');
        },
      });
      return Promise.resolve();
    });
  }

  /**
   * Back to the summary, the request kept. Unsubscribing cancels the HTTP request; the server may
   * still finish the generation and save it: it then shows in the trainer's list.
   */
  protected cancel(): void {
    this.generation?.unsubscribe();
    this.backToForm();
  }

  protected backToForm(): void {
    this.phase.set('FORM');
  }

  /** The id of the generation saved. `undefined` only for a request the form already refuses. */
  private send(model: NewRequestModel): Observable<string> | undefined {
    if (model.kind === 'TEACHING_METHOD') {
      const request = toTeachingMethodRequest(model);
      if (!request.success) return undefined;
      return this.teachingMethodApi
        .create(request.data)
        .pipe(map(({ generationId }) => generationId));
    }
    if (model.kind === 'LESSON_PLAN') {
      const request = toLessonPlanRequest(model, this.ownDurations());
      if (!request.success) return undefined;
      return this.lessonPlanApi.create(request.data).pipe(map(({ generationId }) => generationId));
    }
    return undefined;
  }
}
