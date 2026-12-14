// Teaching method card proposed by the LLM (CA1, ADR-0006): the method, how to run it, and the
// subject matter to teach with it, so that the card is enough on its own.
// As for the lesson plan, Zod checks the SHAPE only. The business rules (method allowed, total
// duration, matter present, sources given) live in the domain (`validateTeachingMethodProposal`):
// a violation there goes back to the LLM as a precise correction request.
import { z } from 'zod';
import {
  CompetencyCodeSchema,
  IdSchema,
  isCompetencyOfTraining,
  TextSchema,
  TrainingCodeSchema,
} from './common.js';
import { ExerciseProposalSchema, ExerciseSchema } from './exercise.js';
import { GenerationSourceSchema, type RemainingError } from './generation.js';
import {
  MAX_TEACHING_METHOD_DURATION_MIN,
  NOTION_MAX_LENGTH,
  NOTION_MIN_LENGTH,
} from './limits.js';

export const TeachingMethodStepSchema = z.strictObject({
  title: z.string(),
  /** Checked by the domain rules INVALID_DURATION and TOTAL_DURATION_MISMATCH, not here. */
  durationMin: z.number(),
  /** What the trainer says or asks the learners to do during this step. */
  instructions: z.string(),
});
export type TeachingMethodStep = z.infer<typeof TeachingMethodStepSchema>;

/** A part of the subject matter, with the excerpts it was written from (OWASP LLM09). */
export const TeachingMethodContentSectionSchema = z.strictObject({
  title: z.string(),
  text: z.string(),
  sources: z.array(GenerationSourceSchema),
});
export type TeachingMethodContentSection = z.infer<typeof TeachingMethodContentSectionSchema>;

export const TeachingMethodProposalSchema = z.strictObject({
  /** The code of one of the method cards given to the LLM (`TeachingMethod.code`). */
  methodCode: z.string(),
  title: z.string(),
  /** Why this method for this notion and this group, with its sources. */
  justification: z.strictObject({
    text: z.string(),
    sources: z.array(GenerationSourceSchema),
  }),
  /** The timed sequence of the session. */
  steps: z.array(TeachingMethodStepSchema),
  materials: z.array(z.string()),
  variant: z.string(),
  /** The subject matter, in sections (`content`, as the stored generation column). */
  content: z.array(TeachingMethodContentSectionSchema),
  /** Only when the trainer asked for them (`withExercises`, n° 25). */
  exercises: z.array(ExerciseProposalSchema).optional(),
});
export type TeachingMethodProposal = z.infer<typeof TeachingMethodProposalSchema>;

/**
 * The schema the LLM answers with: exercises required when asked, absent otherwise. The schema
 * says it, not only the prompt: a card with exercises nobody asked for is refused. Typed as the
 * general proposal: the link "asked ⇔ present" holds at run time, by the schema chosen.
 */
export function teachingMethodProposalSchemaFor(
  withExercises: boolean,
): z.ZodType<TeachingMethodProposal> {
  return withExercises
    ? TeachingMethodProposalSchema.required({ exercises: true })
    : TeachingMethodProposalSchema.omit({ exercises: true });
}

/**
 * A generated teaching method card as stored and shown: the proposal, each exercise with the status
 * of its solution, which the code sets (TO_VERIFY, then VERIFIED at the validation, OWASP LLM09).
 */
export const GeneratedTeachingMethodSchema = TeachingMethodProposalSchema.extend({
  exercises: z.array(ExerciseSchema).optional(),
});
export type GeneratedTeachingMethod = z.infer<typeof GeneratedTeachingMethodSchema>;

/**
 * What the trainer asks for. Free text is limited to the notion, which names a subject, never a
 * learner. The trainer, the group and the document are checked by the server (OWASP A01).
 */
export const TeachingMethodRequestSchema = z
  .strictObject({
    trainingCode: TrainingCodeSchema,
    notion: TextSchema.min(NOTION_MIN_LENGTH).max(NOTION_MAX_LENGTH),
    durationMin: z.int().min(1).max(MAX_TEACHING_METHOD_DURATION_MIN),
    /** Without a group, a standard card (ADR-0003). */
    groupId: IdSchema.optional(),
    /** An imported PDF whose excerpts are added to those of the course materials. */
    referenceDocumentId: IdSchema.optional(),
    /** Exercises by level, with their solutions (CA31). */
    withExercises: z.boolean().default(false),
    /**
     * The competency the exercises train, chosen by the trainer: required with `withExercises`,
     * refused without. Its existence in the framework is checked by the server.
     */
    competencyCode: CompetencyCodeSchema.optional(),
  })
  .superRefine(({ trainingCode, withExercises, competencyCode }, ctx) => {
    if (withExercises && competencyCode === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Choose the competency of the exercises',
        path: ['competencyCode'],
      });
    }
    if (!withExercises && competencyCode !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'A competency is only asked with exercises',
        path: ['competencyCode'],
      });
    }
    if (competencyCode !== undefined && !isCompetencyOfTraining(competencyCode, trainingCode)) {
      ctx.addIssue({
        code: 'custom',
        message: `Not a competency of the ${trainingCode} training`,
        path: ['competencyCode'],
      });
    }
  });
export type TeachingMethodRequest = z.infer<typeof TeachingMethodRequestSchema>;

/** The answer of `POST /teaching-methods`: the card saved waiting for validation, and its errors. */
export interface CreatedTeachingMethod {
  generationId: string;
  proposal: GeneratedTeachingMethod;
  /** `{ rule, location }` only: the front writes the message, without any text of the LLM. */
  remainingErrors: RemainingError[];
}
