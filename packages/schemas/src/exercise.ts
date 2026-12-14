// Exercises by level (CA31, ADR-0006 revised on 2026-12-09): one schema for the teaching method
// (when the trainer asks `withExercises`) and, later, for the chapters of a generated course
// material (ADR-0010). As for the other proposals, Zod checks the SHAPE; which levels must be
// covered is a domain rule (`checkExerciseCoverage`), corrected in the loop.
import { z } from 'zod';

/**
 * At most 4 levels and a bonus are asked for: 12 leaves room for a second exercise on some
 * levels, and keeps the answer and each correction small (OWASP LLM10).
 */
export const MAX_EXERCISES = 12;

/** A level of the competency framework: 0 (none) to 3 (mastery). */
export const ExerciseLevelSchema = z.literal([0, 1, 2, 3]);
export type ExerciseLevel = z.infer<typeof ExerciseLevelSchema>;

const exerciseBase = {
  /** The competency the exercise trains, a code of the framework (`DEV-LOOPS`). */
  competencyCode: z.string(),
  statement: z.string(),
  solution: z.string(),
};

/**
 * An exercise as the LLM proposes it: for one level (`targetLevel`) OR a bonus for the most
 * advanced, never both. Two shapes rather than two optional fields: the structured output
 * cannot then send both, nor neither.
 */
export const ExerciseProposalSchema = z.union([
  z.strictObject({ ...exerciseBase, targetLevel: ExerciseLevelSchema }),
  z.strictObject({ ...exerciseBase, bonus: z.literal(true) }),
]);
export type ExerciseProposal = z.infer<typeof ExerciseProposalSchema>;

/**
 * A solution written by an LLM can be wrong: TO_VERIFY until the trainer approves the generation,
 * then VERIFIED. Set by the code, never by the LLM (OWASP LLM09).
 */
export const SolutionStatusSchema = z.enum(['TO_VERIFY', 'VERIFIED']);
export type SolutionStatus = z.infer<typeof SolutionStatusSchema>;

/** The body of `PUT /generations/:generationId/exercises/:exerciseNumber/solution-status`. */
export const SolutionStatusChangeSchema = z.strictObject({ solutionStatus: SolutionStatusSchema });
export type SolutionStatusChange = z.infer<typeof SolutionStatusChangeSchema>;

/** An exercise as stored in a generation: the proposal and the status of its solution. */
export const ExerciseSchema = z.union([
  z.strictObject({
    ...exerciseBase,
    targetLevel: ExerciseLevelSchema,
    solutionStatus: SolutionStatusSchema,
  }),
  z.strictObject({ ...exerciseBase, bonus: z.literal(true), solutionStatus: SolutionStatusSchema }),
]);
export type Exercise = z.infer<typeof ExerciseSchema>;
