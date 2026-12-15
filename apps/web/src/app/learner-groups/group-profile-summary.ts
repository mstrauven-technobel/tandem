import {
  type CompetencyCode,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
  MINORITY_THRESHOLD,
  type LearnerGroup,
  PROFILE_RETENTION_MONTHS,
} from '@tandem/schemas';
import { addMonths } from '@tandem/schemas/days';
import { formatDay } from '../shared/dates';
import type { IconName } from '../shared/icon';
import {
  EXPERIENCE_LABELS,
  PARTICIPATION_LABELS,
  SECTOR_LABELS,
  SOFT_SKILL_LABELS,
} from './group-profile-labels';
import { type GroupProfileModel, sumOf, toNewLearnerGroup } from './group-profile-model';

/** A group has no name: the trainer tells it by its size and its end date. */
export function groupLabel(
  { profile, endDate }: Pick<LearnerGroup, 'profile' | 'endDate'>,
  locale: string,
): string {
  return `Groupe de ${profile.size} apprenants, fin le ${formatDay(endDate, locale)}`;
}

/** A request without a group: the generation is the standard version. */
export const NO_GROUP_LABEL = 'Sans groupe (version standard)';

/** The sections of the "Ajuster le profil" step, each folded behind a one-line summary. */
export type ProfileSection =
  'sizeAndParticipation' | 'backgrounds' | 'experience' | 'competencies' | 'softSkills';

/** A section of the profile form: one of the above, or the read-only sources. */
export type SectionKey = ProfileSection | 'sources';

/** The folded sections of the profile, in order: in the wizard and on the profile page. */
export const PROFILE_SECTIONS: readonly { key: SectionKey; title: string; icon: IconName }[] = [
  { key: 'sizeAndParticipation', title: 'Taille et participation', icon: 'groups' },
  { key: 'backgrounds', title: 'Secteurs d’origine', icon: 'work' },
  { key: 'experience', title: 'Expérience professionnelle', icon: 'timeline' },
  { key: 'competencies', title: 'Compétences', icon: 'school' },
  { key: 'softSkills', title: 'Soft skills', icon: 'diversity_3' },
  { key: 'sources', title: 'Sources du profil', icon: 'fact_check' },
];

/** "Informatique 10 · Autres 2": the non-zero counts, in the order of the labels. */
function listCounts<K extends string>(counts: Record<K, number>, labels: Record<K, string>) {
  return (Object.keys(labels) as K[])
    .filter((key) => counts[key] > 0)
    .map((key) => `${labels[key]} ${counts[key]}`)
    .join(' · ');
}

/**
 * "Signaux (visée) · Fonctions, Tableaux (prérequis)" when the ticked competencies are known (the
 * wizard), "Signaux · Fonctions · Tableaux" otherwise: a saved profile does not keep which ones
 * were targeted.
 */
export function competencySummary(
  model: GroupProfileModel,
  labelOf: ReadonlyMap<CompetencyCode, string>,
  targetCodes?: readonly CompetencyCode[],
): string {
  const names = model.competencies.map(({ code }) => ({
    name: labelOf.get(code) ?? code,
    target: targetCodes?.includes(code) ?? false,
  }));
  if (targetCodes === undefined) return names.map(({ name }) => name).join(' · ');
  const targets = names.filter(({ target }) => target).map(({ name }) => name);
  const prerequisites = names.filter(({ target }) => !target).map(({ name }) => name);
  return [
    targets.length > 0 && `${targets.join(', ')} (${targets.length > 1 ? 'visées' : 'visée'})`,
    prerequisites.length > 0 && `${prerequisites.join(', ')} (prérequis)`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The one-line summary of each section, read in its folded header and in the "Vérifier" step. */
export function sectionSummaries(
  model: GroupProfileModel,
  competencies: string,
): Record<ProfileSection, string> {
  const participation =
    model.participation === ''
      ? 'participation à choisir'
      : `participation ${PARTICIPATION_LABELS[model.participation].toLowerCase()}`;
  return {
    sizeAndParticipation: `${model.size} apprenants · ${participation}`,
    backgrounds: listCounts(model.backgrounds, SECTOR_LABELS) || 'À saisir',
    experience: listCounts(model.experience, EXPERIENCE_LABELS) || 'À saisir',
    competencies,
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
  const problems: Partial<Record<ProfileSection, string>> = {};
  for (const section of brokenSections(model)) problems[section] = problemOf(section, model);
  return problems;
}

/** The sections where the schema finds an issue, or where a total is wrong. */
function brokenSections(model: GroupProfileModel): Set<ProfileSection> {
  const result = toNewLearnerGroup(model);
  if (result.success) return new Set();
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
  return broken;
}

/** How a broken section breaks its rule, in the words of its header. */
function problemOf(section: ProfileSection, model: GroupProfileModel): string {
  const { size } = model;
  switch (section) {
    case 'sizeAndParticipation':
      return Number.isInteger(size) && size >= MIN_GROUP_SIZE && size <= MAX_GROUP_SIZE
        ? 'Participation à choisir'
        : `${size} apprenants : de ${MIN_GROUP_SIZE} à ${MAX_GROUP_SIZE}`;
    case 'backgrounds':
      return sumOf(model.backgrounds) === size
        ? `Moins de ${MINORITY_THRESHOLD} apprenants dans un secteur : comptez-les dans « Autres »`
        : totalProblem(model.backgrounds, size);
    case 'experience':
      return totalProblem(model.experience, size);
    case 'competencies':
      return `Le total de chaque compétence doit faire ${size}`;
    case 'softSkills':
      return `0, ou de ${MINORITY_THRESHOLD} à ${size} apprenants`;
  }
}

/** A grid whose counts do not add up to the group: its total, or that a count is not a number. */
function totalProblem(counts: Record<string, number>, size: number): string {
  return isWhole(Object.values(counts))
    ? `Total ${sumOf(counts)} / ${size}`
    : 'Un effectif est vide ou n’est pas un nombre entier';
}

/** The day the profile is purged, as `YYYY-MM-DD`: `PROFILE_RETENTION_MONTHS` after the session. */
export const purgeDay = (endDate: string): string => addMonths(endDate, PROFILE_RETENTION_MONTHS);

/**
 * What the folded header of a section says: its problem if it has one, else its summary. V1: the
 * trainer's input is the only source (ADR-0003); the learners' questionnaire comes in V2.
 */
export function sectionHeader(
  key: SectionKey,
  problems: Partial<Record<ProfileSection, string>>,
  summaries: Record<ProfileSection, string>,
): string {
  if (key === 'sources') return 'Formateur';
  return problems[key] ?? summaries[key];
}
