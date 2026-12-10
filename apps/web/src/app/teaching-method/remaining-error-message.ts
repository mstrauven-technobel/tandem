import type { RemainingError, ViolationLocation } from '@tandem/schemas';

/**
 * The message of a rule the card still breaks, written by the front from `{ rule, location }`
 * (ADR-0006): codes and positions only, so no text of the LLM is shown as if it were ours.
 */
const RULES: Partial<Record<RemainingError['rule'], string>> = {
  METHOD_EXCLUDED: 'La méthode choisie fait partie de celles que vous avez exclues',
  METHOD_NOT_PROVIDED: 'La méthode choisie ne fait pas partie des fiches méthode proposées',
  INVALID_DURATION: 'La durée n’est pas un nombre entier de minutes supérieur à 0',
  TOTAL_DURATION_MISMATCH: 'La somme des étapes ne correspond pas à la durée de la séance',
  CONTENT_MISSING: 'La matière à enseigner manque',
  SECTION_SOURCE_MISSING: 'Aucune source n’est citée',
  JUSTIFICATION_SOURCE_MISSING: 'La justification ne cite aucune source',
  UNKNOWN_SOURCE: 'Une source citée ne fait pas partie des extraits fournis',
};

const PLACES: Record<keyof ViolationLocation, string> = {
  day: 'jour',
  block: 'bloc',
  section: 'section',
  exercise: 'exercice',
  step: 'étape',
};

export function remainingErrorMessage({ rule, location }: RemainingError): string {
  const message = RULES[rule] ?? `Règle ${rule} non respectée`;
  const where = (Object.keys(PLACES) as (keyof ViolationLocation)[])
    .filter((key) => location[key] !== undefined)
    .map((key) => `${PLACES[key]} ${location[key]}`);
  return where.length === 0 ? `${message}.` : `${message} (${where.join(', ')}).`;
}
