// Prerequisite gaps of a group (CA8, ADR-0011): from the levels of the group profile, how many
// learners lack a prerequisite, and how many have an unknown level. A pure rule: the profile and
// the prerequisite pairs are read by the use case.
import { type CompetencyCode, ExerciseLevelSchema, type GroupDescription } from '@tandem/schemas';

/** A prerequisite is acquired from this level: at level 1 the learner reads, at 2 they do it alone. */
const ACQUIRED_LEVEL = 2;

const NOT_ACQUIRED_LEVELS = [...ExerciseLevelSchema.values]
  .filter((level) => level < ACQUIRED_LEVEL)
  .map((level) => `${level}` as const);

export interface PrerequisiteGap {
  competencyCode: CompetencyCode;
  /** Learners below `ACQUIRED_LEVEL`: a count, never who (aggregated data, ADR-0003). */
  learnerCount: number;
  /** Learners whose level the trainer does not know: neither a gap nor acquired. */
  unknownCount: number;
}

/** "`competencyCode` requires `prerequisiteCode`", as in the competency framework. */
export interface PrerequisitePair {
  competencyCode: CompetencyCode;
  prerequisiteCode: CompetencyCode;
}

type CompetencyLevels = GroupDescription['competencies'][number];

/**
 * The profile is the scope (ADR-0011): only a competency of the profile that is a prerequisite of
 * another competency of the profile is checked. Sorted by code, for stable prompts and tests.
 */
export function detectPrerequisiteGaps(
  competencies: readonly CompetencyLevels[],
  prerequisites: readonly PrerequisitePair[],
): PrerequisiteGap[] {
  const profileCodes = new Set(competencies.map((competency) => competency.code));
  const checkedCodes = new Set(
    prerequisites
      .filter(
        (pair) => profileCodes.has(pair.competencyCode) && profileCodes.has(pair.prerequisiteCode),
      )
      .map((pair) => pair.prerequisiteCode),
  );

  return competencies
    .filter((competency) => checkedCodes.has(competency.code))
    .map((competency) => ({
      competencyCode: competency.code,
      learnerCount: NOT_ACQUIRED_LEVELS.reduce(
        (total, level) => total + competency.levels[level],
        0,
      ),
      unknownCount: competency.levels.unknown,
    }))
    .filter((gap) => gap.learnerCount > 0 || gap.unknownCount > 0)
    .sort((a, b) => a.competencyCode.localeCompare(b.competencyCode));
}
