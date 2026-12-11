import type { MethodExclusionReason } from '@tandem/schemas';

/** A method's line on the preferences screen: one choice, or nothing yet. */
export type MethodChoice = 'COMFORTABLE' | 'TO_DISCOVER' | 'EXCLUDED';

export const METHOD_CHOICES: readonly { value: MethodChoice; label: string; meaning: string }[] = [
  { value: 'COMFORTABLE', label: 'À l’aise', meaning: 'Proposée telle quelle.' },
  { value: 'TO_DISCOVER', label: 'À découvrir', meaning: 'Proposée en version guidée.' },
  { value: 'EXCLUDED', label: 'Exclue', meaning: 'Jamais proposée.' },
];

export const EXCLUSION_REASON_LABELS: Record<MethodExclusionReason, string> = {
  NOT_SUITED_TO_SUBJECT: 'Ne convient pas à la matière',
  NOT_SUITED_TO_GROUP: 'Ne convient pas aux groupes',
  NOT_COMFORTABLE: 'Pas à l’aise avec cette méthode',
  TOO_LONG: 'Trop longue',
  TOO_COMPLEX_TO_SET_UP: 'Trop complexe à mettre en place',
  MATERIAL_UNAVAILABLE: 'Matériel indisponible',
  ROOM_NOT_SUITABLE: 'Salle inadaptée',
  REMOTE_INCOMPATIBLE: 'Incompatible avec le distanciel',
  BAD_EXPERIENCE: 'Mauvaise expérience',
  OTHER: 'Autre',
};
