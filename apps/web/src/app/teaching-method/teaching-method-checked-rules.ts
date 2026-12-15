import type { GeneratedTeachingMethod } from '@tandem/schemas';
import type { CheckedRule } from '../generations/rule-checklist';
import { FIRST_EXERCISE_LEVEL, LAST_EXERCISE_LEVEL } from './exercise-levels';

/** The rules of a teaching method card, as the trainer reads them. */
export const TEACHING_METHOD_RULES: readonly CheckedRule[] = [
  {
    label: 'Une méthode du catalogue proposé, hors de vos exclusions',
    rules: ['METHOD_NOT_PROVIDED', 'METHOD_EXCLUDED'],
  },
  { label: 'Des étapes qui remplissent la durée de la séance', rules: ['TOTAL_DURATION_MISMATCH'] },
  { label: 'La matière à enseigner, prête à l’emploi', rules: ['CONTENT_MISSING'] },
  {
    label: 'Une justification et une matière qui citent les supports',
    rules: ['JUSTIFICATION_SOURCE_MISSING', 'SECTION_SOURCE_MISSING', 'UNKNOWN_SOURCE'],
  },
  { label: 'Des durées en minutes entières', rules: ['INVALID_DURATION'] },
  { label: 'Des diagrammes d’un type accepté, sans ligne interdite', rules: ['DIAGRAM_INVALID'] },
];

/** Only for a card asked with exercises (`withExercises`, n° 25). */
export const EXERCISE_RULES: readonly CheckedRule[] = [
  {
    label: `Un exercice par niveau, de ${FIRST_EXERCISE_LEVEL} à ${LAST_EXERCISE_LEVEL}, et un bonus`,
    rules: ['EXERCISE_LEVEL_MISSING', 'EXERCISE_BONUS_MISSING'],
  },
  {
    label: 'Des exercices complets, en nombre raisonnable',
    rules: ['EXERCISE_INVALID', 'EXERCISE_TOO_MANY'],
  },
];

/** The exercise rules only for a card asked with exercises: the others were never checked. */
export function teachingMethodRules(
  teachingMethod: GeneratedTeachingMethod,
): readonly CheckedRule[] {
  return teachingMethod.exercises === undefined
    ? TEACHING_METHOD_RULES
    : [...TEACHING_METHOD_RULES, ...EXERCISE_RULES];
}
