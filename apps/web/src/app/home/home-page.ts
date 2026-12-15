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
import {
  GENERATION_KIND_DESCRIPTIONS,
  GENERATION_KIND_LABELS,
} from '../generations/generation-labels';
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
  kind: GenerationKind;
  notion: string;
  group: string;
  createdAt: string;
  approved: boolean;
  remainingErrorCount: number;
  /** CA9: a cited material, or the group profile, has a newer version since. */
  materialChanged: boolean;
  profileChanged: boolean;
}

/** The columns of the table, in order: also those it can be sorted by. */
const COLUMNS = ['notion', 'group', 'createdAt', 'state'] as const;
type Column = (typeof COLUMNS)[number];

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

/** One row per generation, its group named from the trainer's groups. */
function toRows(
  generations: readonly GenerationSummary[],
  groups: ReadonlyMap<string, LearnerGroup>,
  locale: string,
): GenerationRow[] {
  return generations.map(
    ({
      generationId,
      kind,
      notion,
      trainingCode,
      groupId,
      createdAt,
      status,
      remainingErrorCount,
      changes,
    }) => {
      const group = groupId === null ? undefined : groups.get(groupId);
      return {
        generationId,
        kind,
        notion,
        // Without a group, or once purged (its id cleared): the standard version.
        group: group
          ? `${trainingCode} · fin le ${formatDay(group.endDate, locale)}`
          : `${trainingCode} · sans groupe`,
        createdAt,
        approved: status === 'APPROVED',
        remainingErrorCount,
        materialChanged: changes.materials.length > 0,
        profileChanged: changes.profile !== null,
      };
    },
  );
}

/**
 * The rows in the order the trainer chose. `MatSort` gives the column as any text: a column the
 * table does not have, or no direction, leaves the order as it is.
 */
function sortRows(rows: GenerationRow[], { active, direction }: Sort): GenerationRow[] {
  const column = COLUMNS.find((name) => name === active);
  if (column === undefined || direction === '') return rows;
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => sign * compare(a, b, column));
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
  protected readonly kindLabels = GENERATION_KIND_LABELS;
  protected readonly kindDescriptions = GENERATION_KIND_DESCRIPTIONS;
  protected readonly columns = COLUMNS;

  protected readonly generations = rxResource({ stream: () => this.generationApi.list() });
  private readonly groups = rxResource({ stream: () => this.groupApi.list() });
  protected readonly hasGroup = computed(
    () => this.groups.hasValue() && this.groups.value().length > 0,
  );

  /** Most recent first, until the trainer sorts by another column. */
  protected readonly sort = signal<Sort>({ active: 'createdAt', direction: 'desc' });

  private readonly groupsById = computed(
    () =>
      new Map(
        (this.groups.hasValue() ? this.groups.value() : []).map((group) => [
          group.profile.groupId,
          group,
        ]),
      ),
  );

  protected readonly tabs = computed(() => {
    const generations = this.generations.hasValue() ? this.generations.value() : [];
    const rows = toRows(generations, this.groupsById(), this.locale);
    return TABS.map(({ kind, label }) => ({
      label,
      rows: sortRows(
        rows.filter((row) => row.kind === kind),
        this.sort(),
      ),
    }));
  });

  /** The whole row opens the generation, with the keyboard too: it is focusable. */
  protected showGeneration(row: GenerationRow): void {
    void this.router.navigate(['/generations', row.generationId]);
  }
}
