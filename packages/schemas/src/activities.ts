// The activities a trainer may impose on a plan (ADR-0012, revision of 2026-12-10): a closed list,
// so no free text, and no personal data, reaches the prompt or the stored settings. In a file
// without Zod: the front imports the labels (`@tandem/schemas/activities`) for its checkboxes.

/** Code → French label, shown to the trainer and given to the LLM. A hypothesis to confirm with trainers. */
export const ACTIVITY_LABELS = {
  QUIZ: 'Quiz de validation',
  LIVE_CODING: 'Démonstration en direct',
  PAIR_PROGRAMMING: 'Travail en binôme',
  CODE_REVIEW: 'Revue de code en groupe',
  KATA: 'Exercice court chronométré',
  ICE_BREAKER: 'Brise-glace',
} as const;

export type ActivityCode = keyof typeof ACTIVITY_LABELS;

/** For `z.enum`, which needs a non-empty tuple. */
export const ACTIVITY_CODES = Object.keys(ACTIVITY_LABELS) as [ActivityCode, ...ActivityCode[]];
