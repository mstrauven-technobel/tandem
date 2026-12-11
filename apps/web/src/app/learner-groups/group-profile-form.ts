import { DatePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form, FormField, max, min, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { type MatStepper, MatStepperModule } from '@angular/material/stepper';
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
  sumOf,
  toNewLearnerGroup,
  withPrefill,
} from './group-profile-model';
import {
  competencyNames,
  type ProfileSection,
  purgeDay,
  sectionProblems,
  sectionSummaries,
} from './group-profile-summary';
import { LearnerGroupApi } from './learner-group-api';

/** The folded sections of the "Ajuster le profil" step, in order. `sources` is read only. */
const SECTIONS: readonly { key: ProfileSection | 'sources'; title: string }[] = [
  { key: 'sizeAndParticipation', title: 'Taille et participation' },
  { key: 'backgrounds', title: 'Secteurs d’origine' },
  { key: 'experience', title: 'Expérience professionnelle' },
  { key: 'competencies', title: 'Compétences' },
  { key: 'softSkills', title: 'Soft skills' },
  { key: 'sources', title: 'Sources du profil' },
];

/**
 * Creation of a group profile (CA4, ADR-0003), in three steps: describe the group (training,
 * session, targeted competencies, persona), adjust the prefilled counts, check, then create.
 * Closed values only (security.md): every field is a choice or a count, never free text.
 */
@Component({
  selector: 'app-group-profile-form',
  imports: [
    DatePipe,
    FormField,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatChipsModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatInputModule,
    MatListModule,
    MatRadioModule,
    MatSelectModule,
    MatStepperModule,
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
  protected readonly sections = SECTIONS;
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
  protected readonly problems = computed(() => sectionProblems(this.model()));
  protected readonly adjustStepComplete = computed(() => Object.keys(this.problems()).length === 0);
  protected readonly summaries = computed(() =>
    sectionSummaries(
      this.model(),
      competencyNames(this.model(), this.targetCodes(), this.labelOf()),
    ),
  );

  // Step 3, "Vérifier".
  protected readonly purgeDay = computed(() => purgeDay(this.model().endDate));

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly saved = signal<LearnerGroup | undefined>(undefined);

  /** The problem of a section if it has one, else its summary: what its folded header says. */
  protected headerOf(key: ProfileSection | 'sources'): string {
    // V1: the trainer's input is the only source (ADR-0003); the questionnaire comes in V2.
    if (key === 'sources') return 'Formateur';
    return this.problems()[key] ?? this.summaries()[key];
  }

  protected hasProblem(key: ProfileSection | 'sources'): boolean {
    return key !== 'sources' && this.problems()[key] !== undefined;
  }

  protected isTarget(code: CompetencyCode): boolean {
    return this.targetCodes().includes(code);
  }

  protected levelTotal(index: number): number {
    const competency = this.model().competencies[index];
    return competency ? sumOf({ ...competency.levels }) : 0;
  }

  /**
   * Prefills the counts from the persona, scaled to the group, or with zeros when starting from
   * scratch, then opens step 2. Back at step 1 with nothing changed, the adjusted counts are kept.
   */
  protected toAdjustStep(stepper: MatStepper): void {
    if (!this.groupStepComplete()) return;
    const { personaId, size, trainingCode } = this.model();
    const from = JSON.stringify([trainingCode, personaId, size, this.targetCodes()]);
    if (from !== this.prefilledFrom) {
      const persona = this.personas.value()?.find(({ id }) => id === personaId);
      const prefill =
        personaId === FROM_SCRATCH
          ? fromScratchPrefill(size, this.targetCodes())
          : persona && applyPersona(persona, size, this.targetCodes(), this.competencies());
      if (!prefill) return;
      this.model.update((model) => withPrefill(model, prefill));
      this.prefilledFrom = from;
    }
    stepper.next();
  }

  protected create(): void {
    void submit(this.profileForm, async () => {
      const result = toNewLearnerGroup(this.model());
      // The steps already refuse an invalid profile: this only narrows the type.
      if (!result.success) return;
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
