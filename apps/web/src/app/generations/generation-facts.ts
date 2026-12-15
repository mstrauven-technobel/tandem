import type {
  GenerationChanges,
  GenerationDetail,
  GenerationKind,
  SolutionStatus,
} from '@tandem/schemas';
import { formatDay } from '../shared/dates';
import { formatMinutes } from '../shared/durations';
import { GENERATION_KIND_LABELS } from './generation-labels';

/** What was asked, in one line: kind, training, group, a plan's volume, creation date. */
export function generationFacts(
  detail: GenerationDetail,
  groupLabel: string,
  locale: string,
): string {
  const volume =
    detail.kind === 'LESSON_PLAN'
      ? [
          `${detail.lessonPlan.settings.dayCount} jour(s)`,
          `${formatMinutes(detail.lessonPlan.settings.theoryDurationMin)} de théorie`,
        ]
      : [];
  return [
    GENERATION_KIND_LABELS[detail.kind] ?? '',
    detail.trainingCode,
    groupLabel,
    ...volume,
    `créée le ${formatDay(detail.createdAt, locale)}`,
  ].join(' · ');
}

/** CA9, one line per change, with the version cited and the current one. */
export function changeLines({ materials, profile }: GenerationChanges): string[] {
  const lines = materials.map(
    ({ title, citedVersion, currentVersion }) =>
      `Support « ${title} » : construit sur la v${citedVersion}, support en v${currentVersion}.`,
  );
  if (profile) {
    lines.push(
      `Profil du groupe : construit sur la v${profile.citedVersion}, profil en v${profile.currentVersion}.`,
    );
  }
  return lines;
}

export function changesTitle(kind: GenerationKind): string {
  return `Ce qui a changé depuis ${kind === 'LESSON_PLAN' ? 'ce plan' : 'cette fiche'}`;
}

/** The card with one solution ticked or unticked, once the API saved it; `exerciseNumber` counts from 1. */
export function withSolutionStatus(
  detail: GenerationDetail,
  exerciseNumber: number,
  solutionStatus: SolutionStatus,
): GenerationDetail {
  if (detail.kind !== 'TEACHING_METHOD') return detail;
  const { proposal } = detail.teachingMethod;
  const exercises = proposal.exercises?.map((exercise, index) =>
    index === exerciseNumber - 1 ? { ...exercise, solutionStatus } : exercise,
  );
  return {
    ...detail,
    teachingMethod: { ...detail.teachingMethod, proposal: { ...proposal, exercises } },
  };
}
