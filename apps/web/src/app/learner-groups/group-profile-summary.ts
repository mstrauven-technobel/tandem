import {
  type CompetencyCode,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
  MINORITY_THRESHOLD,
  PROFILE_RETENTION_MONTHS,
} from '@tandem/schemas';
import { addMonths } from '../shared/dates';
import {
  EXPERIENCE_LABELS,
  PARTICIPATION_LABELS,
  SECTOR_LABELS,
  SOFT_SKILL_LABELS,
} from './group-profile-labels';
import { type GroupProfileModel, sumOf, toNewLearnerGroup } from './group-profile-model';

/** The sections of the "Ajuster le profil" step, each folded behind a one-line summary. */
export type ProfileSection =
  'sizeAndParticipation' | 'backgrounds' | 'experience' | 'competencies' | 'softSkills';

/** Labels of the targeted competencies and of their added prerequisites, in that order. */
export interface CompetencyNames {
  targets: string[];
  prerequisites: string[];
}

/** "Informatique 10 · Autres 2": the non-zero counts, in the order of the labels. */
function listCounts<K extends string>(counts: Record<K, number>, labels: Record<K, string>) {
  return (Object.keys(labels) as K[])
    .filter((key) => counts[key] > 0)
    .map((key) => `${labels[key]} ${counts[key]}`)
    .join(' · ');
}

/** Which competencies of the model were ticked, and which were added as their prerequisites. */
export function competencyNames(
  model: GroupProfileModel,
  targetCodes: readonly CompetencyCode[],
  labelOf: ReadonlyMap<CompetencyCode, string>,
): CompetencyNames {
  const names: CompetencyNames = { targets: [], prerequisites: [] };
  for (const { code } of model.competencies) {
    const name = labelOf.get(code) ?? code;
    (targetCodes.includes(code) ? names.targets : names.prerequisites).push(name);
  }
  return names;
}

/** The one-line summary of each section, read in its folded header and in the "Vérifier" step. */
export function sectionSummaries(
  model: GroupProfileModel,
  names: CompetencyNames,
): Record<ProfileSection, string> {
  const participation =
    model.participation === ''
      ? 'participation à choisir'
      : `participation ${PARTICIPATION_LABELS[model.participation].toLowerCase()}`;
  const competencies = [
    names.targets.length > 0 &&
      `${names.targets.join(', ')} (${names.targets.length > 1 ? 'visées' : 'visée'})`,
    names.prerequisites.length > 0 && `${names.prerequisites.join(', ')} (prérequis)`,
  ].filter(Boolean);
  return {
    sizeAndParticipation: `${model.size} apprenants · ${participation}`,
    backgrounds: listCounts(model.backgrounds, SECTOR_LABELS) || 'À saisir',
    experience: listCounts(model.experience, EXPERIENCE_LABELS) || 'À saisir',
    competencies: competencies.join(' · '),
    softSkills:
      listCounts(model.softSkills, SOFT_SKILL_LABELS) || 'Aucune : à saisir si vous les connaissez',
  };
}

const isWhole = (counts: readonly number[]) => counts.every((count) => Number.isInteger(count));

/** The step 2 field a description issue belongs to: the other fields are entered at step 1. */
const SECTION_OF: Record<string, ProfileSection> = {
  size: 'sizeAndParticipation',
  participation: 'sizeAndParticipation',
  backgrounds: 'backgrounds',
  experience: 'experience',
  competencies: 'competencies',
  softSkills: 'softSkills',
};

/**
 * What is wrong in each section, in French, shown in its header even folded. The rules are the
 * schema's (`toNewLearnerGroup`): this only says which section breaks one, and how, from the model.
 */
export function sectionProblems(model: GroupProfileModel): Partial<Record<ProfileSection, string>> {
  const result = toNewLearnerGroup(model);
  if (result.success) return {};
  const broken = new Set(
    result.error.issues
      .filter(({ path }) => path[0] === 'description')
      .map(({ path }) => SECTION_OF[String(path[1])])
      .filter((section) => section !== undefined),
  );
  const { size } = model;
  // Zod skips the totals (`superRefine`) while a field fails on its own, an empty list of sectors
  // for instance: checked here too, so that every wrong total shows at once.
  if (sumOf(model.backgrounds) !== size) broken.add('backgrounds');
  if (sumOf(model.experience) !== size) broken.add('experience');
  if (model.competencies.some(({ levels }) => sumOf({ ...levels }) !== size)) {
    broken.add('competencies');
  }
  const total = (counts: Record<string, number>) =>
    isWhole(Object.values(counts))
      ? `Total ${sumOf(counts)} / ${size}`
      : 'Un effectif est vide ou n’est pas un nombre entier';

  const problems: Partial<Record<ProfileSection, string>> = {};
  if (broken.has('sizeAndParticipation')) {
    const sizeOk = Number.isInteger(size) && size >= MIN_GROUP_SIZE && size <= MAX_GROUP_SIZE;
    problems.sizeAndParticipation = sizeOk
      ? 'Participation à choisir'
      : `${size} apprenants : de ${MIN_GROUP_SIZE} à ${MAX_GROUP_SIZE}`;
  }
  if (broken.has('backgrounds')) {
    problems.backgrounds =
      sumOf(model.backgrounds) === size
        ? `Moins de ${MINORITY_THRESHOLD} apprenants dans un secteur : comptez-les dans « Autres »`
        : total(model.backgrounds);
  }
  if (broken.has('experience')) problems.experience = total(model.experience);
  if (broken.has('competencies')) {
    problems.competencies = `Le total de chaque compétence doit faire ${size}`;
  }
  if (broken.has('softSkills')) {
    problems.softSkills = `0, ou de ${MINORITY_THRESHOLD} à ${size} apprenants`;
  }
  return problems;
}

/** The day the profile is purged, as `YYYY-MM-DD`: `PROFILE_RETENTION_MONTHS` after the session. */
export const purgeDay = (endDate: string): string => addMonths(endDate, PROFILE_RETENTION_MONTHS);
