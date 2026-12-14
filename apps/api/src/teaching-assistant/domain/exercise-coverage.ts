// Exercises by level (CA31, ADR-0006 revised on 2026-12-09): one exercise for each level the group
// has learners at, on the competency the trainer chose, plus a bonus for the most advanced. Shared
// by the teaching method (`withExercises`) and the chapters of a course material (ADR-0010).
// Pure: the group's levels are given, nothing is read.
import {
  ExerciseLevelSchema,
  MAX_EXERCISES,
  type ExerciseLevel,
  type ExerciseProposal,
  type GroupDescription,
} from '@tandem/schemas';
import type { GenerationViolation } from './generation-violation.js';

const ALL_LEVELS: readonly ExerciseLevel[] = [...ExerciseLevelSchema.values];

/** How many learners of the group are at each level of a competency, as the profile gives it. */
type CompetencyLevels = GroupDescription['competencies'][number];

/**
 * The levels that need an exercise. Without a known level to rely on (no profile, a competency
 * the profile does not have, or only `unknown` learners), every level from 0 to 3: the trainer
 * gets a complete set rather than a guess. `unknown` learners alone never ask for a level.
 */
export function requiredExerciseLevels(
  competencyCode: string,
  groupCompetencies: readonly CompetencyLevels[] | undefined,
): ExerciseLevel[] {
  const levels = groupCompetencies?.find(
    (competency) => competency.code === competencyCode,
  )?.levels;
  const known = ALL_LEVELS.filter((level) => (levels?.[level] ?? 0) > 0);
  return known.length === 0 ? [...ALL_LEVELS] : known;
}

/**
 * Every violation at once (domain.md). Only the exercises on `competencyCode` count for the
 * levels; one on another competency, or empty, is itself a violation, at its position. Messages
 * name the competency, levels, positions and counts: values of the trainer, the profile or the
 * code, never text of the LLM. Location `{}` for a missing exercise, which has no position.
 */
export function checkExerciseCoverage(
  exercises: readonly ExerciseProposal[],
  competencyCode: string,
  groupCompetencies: readonly CompetencyLevels[] | undefined,
): GenerationViolation[] {
  const onCompetency = exercises.filter((exercise) => exercise.competencyCode === competencyCode);
  const covered = new Set(
    onCompetency.flatMap((exercise) => ('targetLevel' in exercise ? [exercise.targetLevel] : [])),
  );

  const missingLevels: GenerationViolation[] = requiredExerciseLevels(
    competencyCode,
    groupCompetencies,
  )
    .filter((level) => !covered.has(level))
    .map((level) => ({
      rule: 'EXERCISE_LEVEL_MISSING',
      message: `No exercise on ${competencyCode} targets level ${level}; add one, with its solution.`,
      location: {},
    }));

  const bonus: GenerationViolation[] = onCompetency.some((exercise) => 'bonus' in exercise)
    ? []
    : [
        {
          rule: 'EXERCISE_BONUS_MISSING',
          message: `No bonus exercise on ${competencyCode}; add one for the most advanced learners, with its solution.`,
          location: {},
        },
      ];

  return [
    ...checkEachExercise(exercises, competencyCode),
    ...missingLevels,
    ...bonus,
    ...checkCount(exercises),
  ];
}

/** An exercise counts only if it trains the chosen competency and has a statement and a solution. */
function checkEachExercise(
  exercises: readonly ExerciseProposal[],
  competencyCode: string,
): GenerationViolation[] {
  return exercises.flatMap((exercise, index) => {
    const problems = [
      ...(exercise.competencyCode === competencyCode ? [] : [`it is not on ${competencyCode}`]),
      ...(exercise.statement.trim() === '' ? ['its statement is empty'] : []),
      ...(exercise.solution.trim() === '' ? ['its solution is empty'] : []),
    ];
    return problems.length === 0
      ? []
      : [
          {
            rule: 'EXERCISE_INVALID' as const,
            message: `Exercise ${index + 1}: ${problems.join(', ')}; fix it or remove it.`,
            location: { exercise: index + 1 },
          },
        ];
  });
}

function checkCount(exercises: readonly ExerciseProposal[]): GenerationViolation[] {
  return exercises.length <= MAX_EXERCISES
    ? []
    : [
        {
          rule: 'EXERCISE_TOO_MANY',
          message: `The card has ${exercises.length} exercises; keep at most ${MAX_EXERCISES}, one per level asked and a bonus first.`,
          location: {},
        },
      ];
}
