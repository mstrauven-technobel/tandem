// Teaching method card proposed by the LLM (CA1, ADR-0006): the method, how to run it, and the
// subject matter to teach with it, so that the card is enough on its own.
// As for the lesson plan, Zod checks the SHAPE only. The business rules (method allowed, total
// duration, matter present, sources given) live in the domain (`validateTeachingMethodProposal`):
// a violation there goes back to the LLM as a precise correction request.
import { z } from 'zod';
import { GenerationSourceSchema } from './generation.js';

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
});
export type TeachingMethodProposal = z.infer<typeof TeachingMethodProposalSchema>;
