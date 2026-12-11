import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form, FormField, max, min, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import {
  applyPersona,
  type CompetencyCode,
  ExperienceRangeSchema,
  type LearnerGroup,
  LowMediumHighSchema,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
  MINORITY_THRESHOLD,
  SectorSchema,
  SoftSkillSchema,
  type TrainingCode,
} from '@tandem/schemas';
import { apiErrorMessage } from '../shared/api-error-message';
import { TrainingSelect } from '../shared/training-select';
import {
  EXPERIENCE_LABELS,
  LEVEL_COLUMNS,
  PARTICIPATION_LABELS,
  SECTOR_LABELS,
  SOFT_SKILL_LABELS,
} from './group-profile-labels';
import {
  emptyGroupProfileModel,
  FROM_SCRATCH,
  fromScratchPrefill,
  type GroupProfileModel,
  sectionsToCorrect,
  sumOf,
  toNewLearnerGroup,
  withPrefill,
} from './group-profile-model';
import { LearnerGroupApi } from './learner-group-api';

/**
 * Creation of a group profile (CA4, ADR-0003): the trainer ticks the targeted competencies, picks
 * a persona (or starts from scratch), `applyPersona` prefills the counts, the trainer adjusts them,
 * then saves. Closed values only (security.md): every field is a choice or a count, never free text.
 */
@Component({
  selector: 'app-group-profile-form',
  imports: [
    FormField,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    MatSelectModule,
    TrainingSelect,
  ],
  templateUrl: './group-profile-form.html',
  styleUrl: './group-profile-form.scss',
})
export class GroupProfileForm {
  private readonly api = inject(LearnerGroupApi);

  protected readonly minSize = MIN_GROUP_SIZE;
  protected readonly maxSize = MAX_GROUP_SIZE;
  protected readonly minorityThreshold = MINORITY_THRESHOLD;
  protected readonly fromScratch = FROM_SCRATCH;
  protected readonly sectors = SectorSchema.options;
  protected readonly ranges = ExperienceRangeSchema.options;
  protected readonly softSkills = SoftSkillSchema.options;
  protected readonly participations = LowMediumHighSchema.options;
  protected readonly levelColumns = LEVEL_COLUMNS;
  protected readonly sectorLabels = SECTOR_LABELS;
  protected readonly experienceLabels = EXPERIENCE_LABELS;
  protected readonly softSkillLabels = SOFT_SKILL_LABELS;
  protected readonly participationLabels = PARTICIPATION_LABELS;
  protected readonly apiErrorMessage = apiErrorMessage;

  protected readonly model = signal<GroupProfileModel>(emptyGroupProfileModel());
  protected readonly profileForm = form(this.model, (path) => {
    required(path.trainingCode);
    min(path.size, MIN_GROUP_SIZE);
    max(path.size, MAX_GROUP_SIZE);
    required(path.endDate);
    required(path.participation);
  });

  /**
   * A `computed`, not `() => this.model().trainingCode`: it notifies only when the training itself
   * changes. With the arrow, any keystroke in the form would empty the ticked competencies below.
   */
  private readonly trainingCode = computed(() => this.model().trainingCode);

  /** The 5 typical groups, loaded once. */
  protected readonly personas = rxResource({ stream: () => this.api.personas() });
  /** The framework of the chosen training, loaded again when the training changes. */
  protected readonly framework = rxResource({
    params: () => this.trainingCode() || undefined,
    stream: ({ params }) => this.api.competencies(params),
  });
  // `value()` throws while a resource is in error: read it through `hasValue()`.
  protected readonly competencies = computed(() =>
    this.framework.hasValue() ? this.framework.value() : [],
  );

  /** The ticked competencies, emptied when the training changes: codes belong to one training. */
  protected readonly targetCodes = linkedSignal<TrainingCode | '', CompetencyCode[]>({
    source: this.trainingCode,
    computation: () => [],
  });
  /** The training the counts were prefilled for: the grid is hidden for any other. */
  private readonly prefilledFor = signal<TrainingCode | ''>('');
  protected readonly prefilled = computed(
    () => this.prefilledFor() !== '' && this.prefilledFor() === this.trainingCode(),
  );

  protected readonly labelOf = computed(
    () => new Map(this.competencies().map(({ code, label }) => [code, label])),
  );
  protected readonly totals = computed(() => {
    const { backgrounds, experience } = this.model();
    return { backgrounds: sumOf(backgrounds), experience: sumOf(experience) };
  });

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly saved = signal<LearnerGroup | undefined>(undefined);

  protected readonly canPrefill = computed(() => {
    const { personaId, size } = this.model();
    return (
      personaId !== '' &&
      Number.isInteger(size) &&
      size >= MIN_GROUP_SIZE &&
      size <= MAX_GROUP_SIZE &&
      this.targetCodes().length > 0
    );
  });

  /**
   * Replaces the counts with the persona's, scaled to the group, or with zeros when starting from
   * scratch: the trainer adjusts them after.
   */
  protected prefill(): void {
    const { personaId, size, trainingCode } = this.model();
    if (!this.canPrefill()) return;
    const persona = this.personas.value()?.find(({ id }) => id === personaId);
    const prefill =
      personaId === FROM_SCRATCH
        ? fromScratchPrefill(size, this.targetCodes())
        : persona && applyPersona(persona, size, this.targetCodes(), this.competencies());
    if (!prefill) return;
    this.model.update((model) => withPrefill(model, prefill));
    this.prefilledFor.set(trainingCode);
    this.saved.set(undefined);
  }

  protected levelTotal(index: number): number {
    const competency = this.model().competencies[index];
    return competency ? sumOf({ ...competency.levels }) : 0;
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.profileForm, async () => {
      const result = toNewLearnerGroup(this.model());
      if (!result.success || !this.prefilled()) {
        this.errorMessage.set(
          this.prefilled()
            ? `À corriger : ${sectionsToCorrect(this.model()).join(', ')}.`
            : 'Choisissez d’abord un groupe type, puis préremplissez le profil.',
        );
        return;
      }
      this.saving.set(true);
      this.errorMessage.set('');
      try {
        this.saved.set(await this.api.create(result.data));
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.saving.set(false);
      }
    });
  }
}
