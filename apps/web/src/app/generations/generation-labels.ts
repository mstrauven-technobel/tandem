import type { GenerationKind } from '@tandem/schemas';

/** What the trainer reads for each kind of generation; a course material has none yet (n° 24). */
export const GENERATION_KIND_LABELS: Partial<Record<GenerationKind, string>> = {
  TEACHING_METHOD: 'Fiche méthode',
  LESSON_PLAN: 'Plan de cours',
};

/** One sentence per kind, the same on the home page and in a new request. */
export const GENERATION_KIND_DESCRIPTIONS: Partial<Record<GenerationKind, string>> = {
  TEACHING_METHOD: 'Une méthode pour une notion, avec la matière prête à l’emploi.',
  LESSON_PLAN: 'Un plan sur une ou plusieurs journées, vérifié par les règles métier.',
};
