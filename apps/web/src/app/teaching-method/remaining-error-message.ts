import type { RemainingError, ViolationLocation } from '@tandem/schemas';

/**
 * The message of a rule the card still breaks, written by the front from `{ rule, location }`
 * (ADR-0006): codes and positions only, so no text of the LLM is shown as if it were ours. Every
 * rule has its message: a new rule does not compile until it gets one.
 */
export const RULE_MESSAGES: Record<RemainingError['rule'], string> = {
  // Lesson plan.
  DAY_NUMBERING: 'Les jours ne sont pas numérotés 1, 2, 3… dans l’ordre',
  THEORY_TOTAL: 'Le total de théorie ne correspond pas à la durée demandée',
  STORYLINE_MISSING: 'Ce jour ne fait jamais référence au fil conducteur',
  STORYLINE_CONTEXT_EMPTY: 'Le fil conducteur n’a pas de contexte',
  STORYLINE_HOOK_UNKNOWN_DAY: 'Un rappel du fil conducteur vise un jour absent du plan',
  STORYLINE_HOOK_EMPTY: 'Un rappel du fil conducteur est vide',
  THEORY_BLOCK_TOO_LONG: 'Un bloc de théorie dépasse la durée maximale',
  THEORY_WITHOUT_PRACTICE: 'Deux blocs de théorie se suivent sans pratique',
  BREAK_MISSING: 'Le temps sans pause dépasse le maximum',
  RECAP_BEFORE_NOTION: 'Un récap revient sur une notion pas encore enseignée',
  IMPOSED_ACTIVITY_MISSING: 'Une activité imposée manque',
  DAY_TOO_LONG: 'La journée dépasse sa durée maximale',
  DAY_COUNT: 'Le nombre de jours ne correspond pas à la demande',
  THEORY_SOURCE_MISSING: 'Un bloc de théorie ne cite aucune source',
  // Every kind.
  INVALID_DURATION: 'La durée n’est pas un nombre entier de minutes supérieur à 0',
  UNKNOWN_SOURCE: 'Une source citée ne fait pas partie des extraits fournis',
  // Teaching method.
  METHOD_EXCLUDED: 'La méthode choisie fait partie de celles que vous avez exclues',
  METHOD_NOT_PROVIDED: 'La méthode choisie ne fait pas partie des fiches méthode proposées',
  TOTAL_DURATION_MISMATCH: 'La somme des étapes ne correspond pas à la durée de la séance',
  CONTENT_MISSING: 'La matière à enseigner manque',
  SECTION_SOURCE_MISSING: 'Aucune source n’est citée',
  JUSTIFICATION_SOURCE_MISSING: 'La justification ne cite aucune source',
  // Exercises by level (n° 25).
  EXERCISE_LEVEL_MISSING: 'Il manque un exercice pour un niveau à couvrir',
  EXERCISE_BONUS_MISSING: 'Il manque un exercice bonus pour les plus avancés',
  EXERCISE_INVALID: 'L’énoncé ou le corrigé d’un exercice est vide',
  EXERCISE_TOO_MANY: 'La fiche compte trop d’exercices',
  // Diagrams (ADR-0016).
  DIAGRAM_INVALID:
    'Un diagramme n’est pas d’un type accepté, est trop long ou contient une ligne interdite',
};

const PLACES: Record<keyof ViolationLocation, string> = {
  day: 'jour',
  block: 'bloc',
  section: 'section',
  exercise: 'exercice',
  step: 'étape',
};

export function remainingErrorMessage({ rule, location }: RemainingError): string {
  const message = RULE_MESSAGES[rule];
  const where = (Object.keys(PLACES) as (keyof ViolationLocation)[])
    .filter((key) => location[key] !== undefined)
    .map((key) => `${PLACES[key]} ${location[key]}`);
  return where.length === 0 ? `${message}.` : `${message} (${where.join(', ')}).`;
}
