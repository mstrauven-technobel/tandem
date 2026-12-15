import { max, min, required, schema } from '@angular/forms/signals';
import {
  applyPersona,
  type Competency,
  type CompetencyCode,
  type ExperienceRange,
  ExperienceRangeSchema,
  type GroupDescription,
  type GroupPersona,
  type GroupProfileUpdate,
  GroupProfileUpdateSchema,
  type LearnerGroup,
  type LowMediumHigh,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
  type NewLearnerGroup,
  NewLearnerGroupSchema,
  type PersonaPrefill,
  type Sector,
  SectorSchema,
  type SoftSkill,
  SoftSkillSchema,
  type TrainingCode,
} from '@tandem/schemas';

type LevelCounts = GroupDescription['competencies'][number]['levels'];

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

/** The field rules of the profile's sections, applied by the form that owns them (`apply`). */
export const sectionRules = schema<GroupProfileModel>((path) => {
  min(path.size, MIN_GROUP_SIZE);
  max(path.size, MAX_GROUP_SIZE);
  required(path.participation);
});

/**
 * The "Partir de zéro" card: no persona, nothing prefilled. Not a slug of `data/personas.json`,
 * whose ids are checked by `SlugSchema` on the API side: they never take this value.
 */
export const FROM_SCRATCH = 'from-scratch';

const zeros = <K extends string>(keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

/** A new group's size until the trainer or a persona sets it: a choice of the front. */
const DEFAULT_GROUP_SIZE = 12;

export const emptyGroupProfileModel = (): GroupProfileModel => ({
  trainingCode: '',
  size: DEFAULT_GROUP_SIZE,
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

/**
 * What the chosen card prefills: zeros from scratch, else the persona scaled to the group and its
 * targeted competencies. `undefined` while the personas are not loaded.
 */
export function prefillFor(
  personaId: string,
  size: number,
  targetCodes: readonly CompetencyCode[],
  personas: readonly GroupPersona[],
  framework: readonly Competency[],
): PersonaPrefill | undefined {
  if (personaId === FROM_SCRATCH) return fromScratchPrefill(size, targetCodes);
  const persona = personas.find(({ id }) => id === personaId);
  return persona && applyPersona(persona, size, targetCodes, framework);
}

/** The non-zero counts of a grid, as the lists of the schema: a count there is positive. */
const nonZero = <K extends string>(counts: Record<K, number>): [K, number][] =>
  (Object.entries(counts) as [K, number][]).filter(([, count]) => count !== 0);

/** The description of the group, as the API takes it. The persona is never part of it. */
const toDescription = (model: GroupProfileModel) => ({
  trainingCode: model.trainingCode,
  size: model.size,
  backgrounds: nonZero(model.backgrounds).map(([sector, count]) => ({ sector, count })),
  experience: nonZero(model.experience).map(([range, count]) => ({ range, count })),
  competencies: model.competencies,
  softSkills: nonZero(model.softSkills).map(([code, count]) => ({ code, count })),
  participation: model.participation,
});

/**
 * What the form sends, checked by the same schema as the API's (A03 stays on the API: this check
 * only spares a round trip). The persona is left out: only the trainer's input is saved.
 */
export function toNewLearnerGroup(model: GroupProfileModel) {
  return NewLearnerGroupSchema.safeParse({
    description: toDescription(model),
    endDate: model.endDate,
  } satisfies Record<keyof NewLearnerGroup, unknown>);
}

/**
 * The next version of a saved profile. `expectedVersion` is the version the form was loaded from:
 * if the profile changed in between, in another tab, the API refuses rather than overwrite it.
 */
export function toGroupProfileUpdate(model: GroupProfileModel, expectedVersion: number) {
  return GroupProfileUpdateSchema.safeParse({
    description: toDescription(model),
    expectedVersion,
  } satisfies Record<keyof GroupProfileUpdate, unknown>);
}

/** The form of a saved group: its lists spread back into grids, a count per closed value. */
export function fromLearnerGroup({ profile, endDate }: LearnerGroup): GroupProfileModel {
  const model = emptyGroupProfileModel();
  for (const { sector, count } of profile.backgrounds) model.backgrounds[sector] = count;
  for (const { range, count } of profile.experience) model.experience[range] = count;
  for (const { code, count } of profile.softSkills) model.softSkills[code] = count;
  return {
    ...model,
    trainingCode: profile.trainingCode,
    size: profile.size,
    endDate,
    participation: profile.participation,
    competencies: profile.competencies.map(({ code, levels }) => ({ code, levels: { ...levels } })),
  };
}

export const sumOf = (counts: Record<string, number>): number =>
  Object.values(counts).reduce((total, count) => total + count, 0);
