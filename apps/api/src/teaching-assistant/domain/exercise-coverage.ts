// Exercises by level on the notion of the card (CA31, ADR-0006 revised on 2026-12-15): one
// exercise for each level from 0 to 3, plus a bonus for the most advanced, with or without a group
// profile. Shared by the teaching method (`withExercises`) and the chapters of a course material
// (ADR-0010). Pure: nothing is read.
import {
  ExerciseLevelSchema,
  MAX_EXERCISES,
  type ExerciseLevel,
  type ExerciseProposal,
} from '@tandem/schemas';
import type { GenerationViolation } from './generation-violation.js';

/** Every level, always: the trainer gets a complete set, whatever the group. */
export const REQUIRED_EXERCISE_LEVELS: readonly ExerciseLevel[] = [...ExerciseLevelSchema.values];

/**
 * Every violation at once (domain.md). An empty exercise does not count for the levels and is
 * itself a violation, at its position. Messages name levels, positions and counts only, never text
 * of the LLM. Location `{}` for a missing exercise, which has no position.
 */
export function checkExerciseCoverage(
  exercises: readonly ExerciseProposal[],
): GenerationViolation[] {
  const complete = exercises.filter(isComplete);
  const covered = new Set(
    complete.flatMap((exercise) => ('targetLevel' in exercise ? [exercise.targetLevel] : [])),
  );

  const missingLevels: GenerationViolation[] = REQUIRED_EXERCISE_LEVELS.filter(
    (level) => !covered.has(level),
  ).map((level) => ({
    rule: 'EXERCISE_LEVEL_MISSING',
    message: `No exercise targets level ${level}; add one on the notion, with its solution.`,
    location: {},
  }));

  const bonus: GenerationViolation[] = complete.some((exercise) => 'bonus' in exercise)
    ? []
    : [
        {
          rule: 'EXERCISE_BONUS_MISSING',
          message:
            'No bonus exercise; add one on the notion for the most advanced learners, with its solution.',
          location: {},
        },
      ];

  return [...checkEachExercise(exercises), ...missingLevels, ...bonus, ...checkCount(exercises)];
}

const isComplete = (exercise: ExerciseProposal): boolean =>
  exercise.statement.trim() !== '' && exercise.solution.trim() !== '';

/** An exercise counts only if it has a statement and a solution. */
function checkEachExercise(exercises: readonly ExerciseProposal[]): GenerationViolation[] {
  return exercises.flatMap((exercise, index) => {
    const problems = [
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
          message: `The card has ${exercises.length} exercises; keep at most ${MAX_EXERCISES}, one per level and a bonus first.`,
          location: {},
        },
      ];
}
