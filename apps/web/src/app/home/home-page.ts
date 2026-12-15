import { DatePipe } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSortModule, type Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { Router, RouterLink } from '@angular/router';
import type { GenerationKind, GenerationSummary, LearnerGroup } from '@tandem/schemas';
import { GenerationApi } from '../generations/generation-api';
import { GENERATION_KIND_DESCRIPTIONS } from '../generations/generation-labels';
import { LearnerGroupApi } from '../learner-groups/learner-group-api';
import { apiErrorMessage } from '../shared/api-error-message';
import { formatDay } from '../shared/dates';
import { Icon } from '../shared/icon';

/** The kinds the trainer can ask for in V1, each with its tab of generations. */
const TABS: readonly { kind: GenerationKind; label: string }[] = [
  { kind: 'TEACHING_METHOD', label: 'Fiches méthode' },
  { kind: 'LESSON_PLAN', label: 'Plans de cours' },
];

/** A generation as a row of the list: its group named, its state in words. */
interface GenerationRow {
  generationId: string;
  notion: string;
  group: string;
  createdAt: string;
  approved: boolean;
  remainingErrorCount: number;
  /** CA9: a cited material, or the group profile, has a newer version since. */
  materialChanged: boolean;
  profileChanged: boolean;
}

type Column = 'notion' | 'group' | 'createdAt' | 'state';

function compare(a: GenerationRow, b: GenerationRow, column: Column): number {
  switch (column) {
    case 'notion':
    case 'group':
      return a[column].localeCompare(b[column], 'fr');
    case 'createdAt':
      // ISO 8601: the order of the text is the order of the dates.
      return a.createdAt.localeCompare(b.createdAt);
    case 'state':
      // To validate first, then by errors: what needs the trainer comes first.
      return (
        Number(a.approved) - Number(b.approved) || b.remainingErrorCount - a.remainingErrorCount
      );
  }
}

/**
 * The home page: what to prepare, then the trainer's generations by kind, each row opening its
 * result page. The API lists only the trainer's own (A01). Without a group yet, it sends the
 * trainer to describe one first: every request is better with it.
 */
@Component({
  selector: 'app-home-page',
  imports: [
    DatePipe,
    Icon,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatProgressBarModule,
    MatSortModule,
    MatTableModule,
    MatTabsModule,
    RouterLink,
  ],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly generationApi = inject(GenerationApi);
  private readonly groupApi = inject(LearnerGroupApi);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);

  protected readonly apiErrorMessage = apiErrorMessage;
  protected readonly kindDescriptions = GENERATION_KIND_DESCRIPTIONS;
  protected readonly columns: Column[] = ['notion', 'group', 'createdAt', 'state'];

  protected readonly generations = rxResource({ stream: () => this.generationApi.list() });
  private readonly groups = rxResource({ stream: () => this.groupApi.list() });
  protected readonly hasGroup = computed(
    () => this.groups.hasValue() && this.groups.value().length > 0,
  );

  /** Most recent first, until the trainer sorts by another column. */
  protected readonly sort = signal<Sort>({ active: 'createdAt', direction: 'desc' });

  protected readonly tabs = computed(() => {
    const generations = this.generations.hasValue() ? this.generations.value() : [];
    const groups = new Map(
      (this.groups.hasValue() ? this.groups.value() : []).map((group) => [
        group.profile.groupId,
        group,
      ]),
    );
    const { active, direction } = this.sort();
    const sign = direction === 'asc' ? 1 : direction === 'desc' ? -1 : 0;
    return TABS.map(({ kind, label }) => {
      const rows = generations
        .filter((generation) => generation.kind === kind)
        .map((generation) => this.toRow(generation, groups));
      if (sign !== 0) rows.sort((a, b) => sign * compare(a, b, active as Column));
      return { label, rows };
    });
  });

  private toRow(
    {
      generationId,
      notion,
      trainingCode,
      groupId,
      createdAt,
      status,
      remainingErrorCount,
      changes,
    }: GenerationSummary,
    groups: ReadonlyMap<string, LearnerGroup>,
  ): GenerationRow {
    const group = groupId === null ? undefined : groups.get(groupId);
    return {
      generationId,
      notion,
      // Without a group, or once purged (its id cleared): the standard version.
      group: group
        ? `${trainingCode} · fin le ${formatDay(group.endDate, this.locale)}`
        : `${trainingCode} · sans groupe`,
      createdAt,
      approved: status === 'APPROVED',
      remainingErrorCount,
      materialChanged: changes.materials.length > 0,
      profileChanged: changes.profile !== null,
    };
  }

  /** The whole row opens the generation, with the keyboard too: it is focusable. */
  protected open(row: GenerationRow): void {
    void this.router.navigate(['/generations', row.generationId]);
  }
}
