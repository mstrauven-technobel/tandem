import { DatePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { apply, form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { type MatStepper, MatStepperModule } from '@angular/material/stepper';
import {
  type CompetencyCode,
  type LearnerGroup,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
  type TrainingCode,
} from '@tandem/schemas';
import { apiErrorMessage } from '../../shared/api-error-message';
import { Icon } from '../../shared/icon';
import { TrainingSelect } from '../../shared/training-select';
import {
  emptyGroupProfileModel,
  FROM_SCRATCH,
  type GroupProfileModel,
  prefillFor,
  sectionRules,
  toNewLearnerGroup,
  withPrefill,
} from '../group-profile-model';
import { GroupProfileSections } from '../group-profile-sections/group-profile-sections';
import {
  competencySummary,
  PROFILE_SECTIONS,
  purgeDay,
  type SectionKey,
  sectionHeader,
  sectionProblems,
  sectionSummaries,
} from '../group-profile-summary';
import { LearnerGroupApi } from '../learner-group-api';

/**
 * Creation of a group profile (CA4, ADR-0003), in three steps: describe the group (training,
 * session, targeted competencies, persona), adjust the prefilled counts, check, then create.
 * Closed values only (security.md): every field is a choice or a count, never free text.
 */
@Component({
  selector: 'app-new-group-page',
  imports: [
    DatePipe,
    FormField,
    GroupProfileSections,
    Icon,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatListModule,
    MatRadioModule,
    MatSelectModule,
    MatStepperModule,
    TrainingSelect,
  ],
  templateUrl: './new-group-page.html',
  styleUrl: './new-group-page.scss',
})
export class NewGroupPage {
  private readonly api = inject(LearnerGroupApi);

  protected readonly minSize = MIN_GROUP_SIZE;
  protected readonly maxSize = MAX_GROUP_SIZE;
  protected readonly fromScratch = FROM_SCRATCH;
  protected readonly sections = PROFILE_SECTIONS;
  protected readonly apiErrorMessage = apiErrorMessage;

  protected readonly model = signal<GroupProfileModel>(emptyGroupProfileModel());
  protected readonly profileForm = form(this.model, (path) => {
    required(path.trainingCode);
    required(path.endDate);
    apply(path, sectionRules);
  });

  /**
   * A `computed`, not `() => this.model().trainingCode`: it notifies only when the training itself
   * changes. With the arrow, any keystroke in the form would empty the ticked competencies below.
   */
  private readonly trainingCode = computed(() => this.model().trainingCode);

  /** The typical groups (`data/personas.json`), loaded once. */
  protected readonly personas = rxResource({ stream: () => this.api.listGroupPersonas() });
  /** The framework of the chosen training, loaded again when the training changes. */
  protected readonly framework = rxResource({
    params: () => this.trainingCode() || undefined,
    stream: ({ params }) => this.api.listCompetencies(params),
  });
  // `value()` throws while a resource is in error: read it through `hasValue()`.
  protected readonly competencies = computed(() =>
    this.framework.hasValue() ? this.framework.value() : [],
  );
  protected readonly labelOf = computed(
    () => new Map(this.competencies().map(({ code, label }) => [code, label])),
  );

  /** The ticked competencies, emptied when the training changes: codes belong to one training. */
  protected readonly targetCodes = linkedSignal<TrainingCode | '', CompetencyCode[]>({
    source: this.trainingCode,
    computation: () => [],
  });

  // Step 1, "Le groupe": everything the prefill needs.
  protected readonly groupStepComplete = computed(() => {
    const { trainingCode, endDate, personaId, size } = this.model();
    return (
      trainingCode !== '' &&
      endDate !== '' &&
      personaId !== '' &&
      Number.isInteger(size) &&
      size >= MIN_GROUP_SIZE &&
      size <= MAX_GROUP_SIZE &&
      this.targetCodes().length > 0
    );
  });
  /** What the counts were last prefilled from: back at step 1, unchanged, they are kept. */
  private prefilledFrom = '';

  // Step 2, "Ajuster le profil": every section right.
  private readonly problems = computed(() => sectionProblems(this.model()));
  protected readonly adjustStepComplete = computed(() => Object.keys(this.problems()).length === 0);
  private readonly summaries = computed(() =>
    sectionSummaries(
      this.model(),
      competencySummary(this.model(), this.labelOf(), this.targetCodes()),
    ),
  );

  // Step 3, "Vérifier".
  protected readonly purgeDay = computed(() => purgeDay(this.model().endDate));

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly createdGroup = signal<LearnerGroup | undefined>(undefined);

  /** What step 3 says of a section: the same line as its folded header at step 2. */
  protected headerOf(key: SectionKey): string {
    return sectionHeader(key, this.problems(), this.summaries());
  }

  /**
   * Prefills the counts from the persona, scaled to the group, or with zeros when starting from
   * scratch, then opens step 2. Back at step 1 with nothing changed, the adjusted counts are kept.
   */
  protected goToAdjustStep(stepper: MatStepper): void {
    if (!this.groupStepComplete()) return;
    if (!this.prefillCounts()) return;
    stepper.next();
  }

  /** Prefills the counts if step 1 changed since; `false` while the personas are not loaded. */
  private prefillCounts(): boolean {
    const { personaId, size, trainingCode } = this.model();
    const from = JSON.stringify([trainingCode, personaId, size, this.targetCodes()]);
    if (from === this.prefilledFrom) return true;
    const prefill = prefillFor(
      personaId,
      size,
      this.targetCodes(),
      this.personas.value() ?? [],
      this.competencies(),
    );
    if (!prefill) return false;
    this.model.update((model) => withPrefill(model, prefill));
    this.prefilledFrom = from;
    return true;
  }

  protected create(): void {
    void submit(this.profileForm, async () => {
      const result = toNewLearnerGroup(this.model());
      // The steps already refuse an invalid profile: this only narrows the type.
      if (!result.success) return;
      this.saving.set(true);
      this.errorMessage.set('');
      try {
        this.createdGroup.set(await this.api.create(result.data));
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.saving.set(false);
      }
    });
  }
}
