// Exercises by level on the notion of the card (CA31, ADR-0006 revised on 2026-12-15): one schema
// for the teaching method (when the trainer asks `withExercises`) and, later, for the chapters of a
// generated course material (ADR-0010). As for the other proposals, Zod checks the SHAPE; which
// levels must be covered is a domain rule (`checkExerciseCoverage`), corrected in the loop.
import { z } from 'zod';
import { DiagramSourceSchema } from './diagram.js';

/**
 * 4 levels and a bonus are asked for: 12 leaves room for a second exercise on some levels, and
 * keeps the answer and each correction small (OWASP LLM10).
 */
export const MAX_EXERCISES = 12;

/** A level on the notion: 0 (discovers it) to 3 (combines or adapts it). */
export const ExerciseLevelSchema = z.literal([0, 1, 2, 3]);
export type ExerciseLevel = z.infer<typeof ExerciseLevelSchema>;

const exerciseBase = {
  statement: z.string(),
  /** A diagram to read, for a notion that is drawn (ADR-0016). */
  statementDiagram: DiagramSourceSchema.optional(),
  /** With a diagram, the text explains the choices of the expected diagram. */
  solution: z.string(),
  /** The expected diagram, for a notion that is drawn (ADR-0016). */
  solutionDiagram: DiagramSourceSchema.optional(),
};

/**
 * Only read: cards stored before the revision of 2026-12-15 still carry the competency the trainer
 * chose. Never written again, and the schemas are strict: without it, they could not be read back.
 */
const storedExerciseBase = {
  ...exerciseBase,
  competencyCode: z.string().optional(),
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
    ...storedExerciseBase,
    targetLevel: ExerciseLevelSchema,
    solutionStatus: SolutionStatusSchema,
  }),
  z.strictObject({
    ...storedExerciseBase,
    bonus: z.literal(true),
    solutionStatus: SolutionStatusSchema,
  }),
]);
export type Exercise = z.infer<typeof ExerciseSchema>;
