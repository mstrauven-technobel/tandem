import {
  type CompetencyCode,
  type ExperienceRange,
  ExperienceRangeSchema,
  type LowMediumHigh,
  type NewLearnerGroup,
  NewLearnerGroupSchema,
  type PersonaPrefill,
  type Sector,
  SectorSchema,
  type SoftSkill,
  SoftSkillSchema,
  type TrainingCode,
} from '@tandem/schemas';

export interface LevelCounts {
  '0': number;
  '1': number;
  '2': number;
  '3': number;
  unknown: number;
}

/**
 * The form of a group profile. One count per closed value, 0 meaning "nobody": the trainer types
 * numbers in a fixed grid, never free text. No null in a signal form model: '' means "not chosen".
 */
export interface GroupProfileModel {
  trainingCode: TrainingCode | '';
  size: number;
  /** Only to prefill: never sent, the API does not know which persona was used (ADR-0003). */
  personaId: string;
  endDate: string;
  participation: LowMediumHigh | '';
  backgrounds: Record<Sector, number>;
  experience: Record<ExperienceRange, number>;
  softSkills: Record<SoftSkill, number>;
  competencies: { code: CompetencyCode; levels: LevelCounts }[];
}

/**
 * The "Partir de zéro" card: no persona, nothing prefilled. Not a slug of `data/personas.json`,
 * whose ids are checked by `SlugSchema` on the API side: they never take this value.
 */
export const FROM_SCRATCH = 'from-scratch';

const zeros = <K extends string>(keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

export const emptyGroupProfileModel = (): GroupProfileModel => ({
  trainingCode: '',
  size: 12,
  personaId: '',
  endDate: '',
  participation: '',
  backgrounds: zeros(SectorSchema.options),
  experience: zeros(ExperienceRangeSchema.options),
  softSkills: zeros(SoftSkillSchema.options),
  competencies: [],
});

/**
 * The model with what the persona prefills (size, sectors, experience, competencies) replaced. The
 * rest is the trainer's: training, end date, participation and soft skills stay as they were.
 */
export function withPrefill(model: GroupProfileModel, prefill: PersonaPrefill): GroupProfileModel {
  const backgrounds = zeros(SectorSchema.options);
  for (const { sector, count } of prefill.backgrounds) backgrounds[sector] = count;
  const experience = zeros(ExperienceRangeSchema.options);
  for (const { range, count } of prefill.experience) experience[range] = count;
  return {
    ...model,
    size: prefill.size,
    backgrounds,
    experience,
    competencies: prefill.competencies.map(({ code, levels }) => ({ code, levels: { ...levels } })),
  };
}

/**
 * What "Partir de zéro" prefills: only the targeted competencies, every level at 0, for the trainer
 * to enter. Sectors and experience stay empty.
 */
export const fromScratchPrefill = (
  size: number,
  targetCodes: readonly CompetencyCode[],
): PersonaPrefill => ({
  size,
  backgrounds: [],
  experience: [],
  competencies: targetCodes.map((code) => ({
    code,
    levels: { '0': 0, '1': 0, '2': 0, '3': 0, unknown: 0 },
  })),
});

/** The non-zero counts of a grid, as the lists of the schema: a count there is positive. */
const nonZero = <K extends string>(counts: Record<K, number>): [K, number][] =>
  (Object.entries(counts) as [K, number][]).filter(([, count]) => count !== 0);

/**
 * What the form sends, checked by the same schema as the API's (A03 stays on the API: this check
 * only spares a round trip). The persona is left out: only the trainer's input is saved.
 */
export function toNewLearnerGroup(model: GroupProfileModel) {
  return NewLearnerGroupSchema.safeParse({
    description: {
      trainingCode: model.trainingCode,
      size: model.size,
      backgrounds: nonZero(model.backgrounds).map(([sector, count]) => ({ sector, count })),
      experience: nonZero(model.experience).map(([range, count]) => ({ range, count })),
      competencies: model.competencies,
      softSkills: nonZero(model.softSkills).map(([code, count]) => ({ code, count })),
      participation: model.participation,
    },
    endDate: model.endDate,
  } satisfies Record<keyof NewLearnerGroup, unknown>);
}

const SECTION_LABELS: Record<string, string> = {
  trainingCode: 'Formation',
  size: 'Taille du groupe',
  backgrounds: 'Secteurs d’origine',
  experience: 'Expérience',
  competencies: 'Niveaux par compétence',
  softSkills: 'Soft skills',
  participation: 'Participation',
  endDate: 'Date de fin de session',
};

/**
 * The parts of the form to correct, in French and without duplicates. The schema's messages are
 * in English and name codes: the trainer reads the section instead, next to its total.
 */
export function sectionsToCorrect(model: GroupProfileModel): string[] {
  const result = toNewLearnerGroup(model);
  if (result.success) return [];
  const keys = result.error.issues.map(({ path }) =>
    String(path[0] === 'description' ? path[1] : path[0]),
  );
  return [...new Set(keys.map((key) => SECTION_LABELS[key] ?? key))];
}

export const sumOf = (counts: Record<string, number>): number =>
  Object.values(counts).reduce((total, count) => total + count, 0);
