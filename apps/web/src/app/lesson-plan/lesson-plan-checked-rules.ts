import type { LessonPlanSettings } from '@tandem/schemas';
import { ACTIVITY_LABELS } from '@tandem/schemas/activities';
import type { CheckedRule } from '../generations/rule-checklist';
import { formatMinutes } from '../shared/durations';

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
