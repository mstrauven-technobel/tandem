import { Component, computed, input } from '@angular/core';
import { type FieldTree, FormField, max, min, required, schema } from '@angular/forms/signals';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatChipsModule } from '@angular/material/chips';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Icon } from '../../shared/icon';
import {
  type CompetencyCode,
  ExperienceRangeSchema,
  LowMediumHighSchema,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
  MINORITY_THRESHOLD,
  SectorSchema,
  SoftSkillSchema,
} from '@tandem/schemas';
import {
  EXPERIENCE_LABELS,
  LEVEL_COLUMNS,
  PARTICIPATION_LABELS,
  SECTOR_LABELS,
  SOFT_SKILL_LABELS,
} from '../group-profile-labels';
import { type GroupProfileModel, sumOf } from '../group-profile-model';
import {
  competencySummary,
  PROFILE_SECTIONS,
  type SectionKey,
  sectionHeader,
  sectionProblems,
  sectionSummaries,
} from '../group-profile-summary';

/** The field rules of the sections, applied by the form that owns them (`apply`). */
export const sectionRules = schema<GroupProfileModel>((path) => {
  min(path.size, MIN_GROUP_SIZE);
  max(path.size, MAX_GROUP_SIZE);
  required(path.participation);
});

/**
 * The counts of a group profile, one folded section each, its header saying its summary or its
 * problem. Shared by the creation wizard and the profile page: the parent owns the form.
 */
@Component({
  selector: 'app-group-profile-sections',
  imports: [
    FormField,
    Icon,
    MatButtonToggleModule,
    MatChipsModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './group-profile-sections.html',
  styleUrl: './group-profile-sections.scss',
})
export class GroupProfileSections {
  readonly fields = input.required<FieldTree<GroupProfileModel>>();
  readonly labelOf = input.required<ReadonlyMap<CompetencyCode, string>>();
  /** The ticked competencies, in the wizard: a saved profile does not keep them, so no roles. */
  readonly targetCodes = input<readonly CompetencyCode[]>();

  protected readonly minSize = MIN_GROUP_SIZE;
  protected readonly minorityThreshold = MINORITY_THRESHOLD;
  protected readonly sections = PROFILE_SECTIONS;
  protected readonly sectors = SectorSchema.options;
  protected readonly ranges = ExperienceRangeSchema.options;
  protected readonly softSkills = SoftSkillSchema.options;
  protected readonly participations = LowMediumHighSchema.options;
  protected readonly levelColumns = LEVEL_COLUMNS;
  protected readonly sectorLabels = SECTOR_LABELS;
  protected readonly experienceLabels = EXPERIENCE_LABELS;
  protected readonly softSkillLabels = SOFT_SKILL_LABELS;
  protected readonly participationLabels = PARTICIPATION_LABELS;

  protected readonly model = computed(() => this.fields()().value());
  private readonly problems = computed(() => sectionProblems(this.model()));
  private readonly summaries = computed(() =>
    sectionSummaries(
      this.model(),
      competencySummary(this.model(), this.labelOf(), this.targetCodes()),
    ),
  );

  protected headerOf(key: SectionKey): string {
    return sectionHeader(key, this.problems(), this.summaries());
  }

  protected hasProblem(key: SectionKey): boolean {
    return key !== 'sources' && this.problems()[key] !== undefined;
  }

  protected isTarget(code: CompetencyCode): boolean {
    return this.targetCodes()?.includes(code) ?? false;
  }

  protected levelTotal(index: number): number {
    const competency = this.model().competencies[index];
    return competency ? sumOf({ ...competency.levels }) : 0;
  }
}
