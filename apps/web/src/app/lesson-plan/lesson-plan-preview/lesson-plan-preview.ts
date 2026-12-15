import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import type {
  LessonBlock,
  LessonPlanProposal,
  LessonPlanSettings,
  RemainingError,
} from '@tandem/schemas';
import { ACTIVITY_LABELS } from '@tandem/schemas/activities';
import { type CheckedRule, RuleChecklist } from '../../generations/rule-checklist';
import { formatMinutes } from '../../shared/durations';
import { Icon, type IconName } from '../../shared/icon';
import { remainingErrorMessage } from '../../generations/remaining-error-message';
import { sourceLabel } from '../../teaching-method/teaching-method-preview';

export const KIND_LABELS: Record<LessonBlock['kind'], string> = {
  THEORY: 'Théorie',
  PRACTICE: 'Pratique',
  ACTIVITY: 'Activité',
  RECAP: 'Récap',
  BREAK: 'Pause',
};

const KIND_ICONS: Record<LessonBlock['kind'], IconName> = {
  THEORY: 'menu_book',
  PRACTICE: 'code',
  ACTIVITY: 'diversity_3',
  RECAP: 'replay',
  BREAK: 'coffee',
};

/** The rules of a plan, with the values of the settings applied (CA3). */
export function lessonPlanRules(settings: LessonPlanSettings): CheckedRule[] {
  const activities = settings.imposedActivities.map((code) => ACTIVITY_LABELS[code]).join(', ');
  return [
    {
      label: `${settings.dayCount} jour(s), numérotés dans l’ordre`,
      rules: ['DAY_COUNT', 'DAY_NUMBERING'],
    },
    {
      label: `${formatMinutes(settings.theoryDurationMin)} de théorie au total`,
      rules: ['THEORY_TOTAL'],
    },
    {
      label: `Des journées de ${formatMinutes(settings.dayLengthMin)} au plus`,
      rules: ['DAY_TOO_LONG'],
    },
    {
      label: `Des blocs de théorie de ${formatMinutes(settings.maxTheoryBlockMin)} au plus`,
      rules: ['THEORY_BLOCK_TOO_LONG'],
    },
    {
      label: `Une pause au moins toutes les ${formatMinutes(settings.breakEveryMin)}`,
      rules: ['BREAK_MISSING'],
    },
    { label: 'De la pratique entre deux blocs de théorie', rules: ['THEORY_WITHOUT_PRACTICE'] },
    { label: 'Un récap seulement sur une notion déjà enseignée', rules: ['RECAP_BEFORE_NOTION'] },
    {
      label: activities === '' ? 'Aucune activité imposée' : `Activités imposées : ${activities}`,
      rules: ['IMPOSED_ACTIVITY_MISSING'],
    },
    {
      label: 'Un fil conducteur, rappelé chaque jour',
      rules: [
        'STORYLINE_MISSING',
        'STORYLINE_CONTEXT_EMPTY',
        'STORYLINE_HOOK_UNKNOWN_DAY',
        'STORYLINE_HOOK_EMPTY',
      ],
    },
    {
      label: 'Chaque bloc de théorie cite un extrait des supports',
      rules: ['THEORY_SOURCE_MISSING', 'UNKNOWN_SOURCE'],
    },
    { label: 'Des durées en minutes entières', rules: ['INVALID_DURATION'] },
  ];
}

/** What a block teaches, reviews or imposes, under its title. */
function blockDetail(block: LessonBlock): string {
  switch (block.kind) {
    case 'THEORY':
    case 'RECAP':
      return block.notions.join(', ');
    case 'ACTIVITY':
      return ACTIVITY_LABELS[block.activityCode];
    case 'PRACTICE':
    case 'BREAK':
      return '';
  }
}

/**
 * The lesson plan as the LLM wrote it, with its rules and the settings the API applied (CA3): what
 * the trainer asked, completed by their preferences and the defaults. One tab per day, marked when
 * one of its blocks breaks a rule: the trainer finds it without opening every day. Every text of the LLM goes through
 * interpolation, which escapes it: never innerHTML (OWASP LLM05).
 */
@Component({
  selector: 'app-lesson-plan-preview',
  imports: [Icon, MatCardModule, MatTabsModule, RuleChecklist],
  templateUrl: './lesson-plan-preview.html',
  styleUrl: './lesson-plan-preview.scss',
})
export class LessonPlanPreview {
  readonly plan = input.required<LessonPlanProposal>();
  readonly settings = input.required<LessonPlanSettings>();
  readonly remainingErrors = input.required<readonly RemainingError[]>();

  protected readonly formatMinutes = formatMinutes;

  protected readonly errorMessages = computed(() =>
    this.remainingErrors().map(remainingErrorMessage),
  );
  protected readonly rules = computed(() => lessonPlanRules(this.settings()));
  /** Every source of the plan once, in the order of the blocks. */
  protected readonly sources = computed(() => [
    ...new Set(
      this.plan().days.flatMap((day) =>
        day.blocks.flatMap((block) =>
          block.kind === 'THEORY' ? block.sources.map(sourceLabel) : [],
        ),
      ),
    ),
  ]);
  protected readonly days = computed(() => {
    const errors = this.remainingErrors();
    return this.plan().days.map((day, dayIndex) => {
      const blocks = day.blocks.map((block, blockIndex) => ({
        kind: KIND_LABELS[block.kind],
        icon: KIND_ICONS[block.kind],
        title: block.title,
        durationMin: block.durationMin,
        detail: blockDetail(block),
        // Positions counted from 1, as the API stores them.
        broken: errors.some(
          ({ location }) => location.day === dayIndex + 1 && location.block === blockIndex + 1,
        ),
      }));
      return {
        day: day.day,
        totalMin: day.blocks.reduce((total, block) => total + block.durationMin, 0),
        hooks: this.plan().storyline.hooks.filter((hook) => hook.day === day.day),
        blocks,
        // A rule broken by the whole day (a missing break, say) marks it too.
        broken: errors.some(({ location }) => location.day === dayIndex + 1),
      };
    });
  });
}
