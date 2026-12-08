// The RAG evaluation set (ADR-0004): questions written by hand, each with the one section a search
// of the course materials must find. The section is the unit everywhere: written, indexed, found,
// evaluated.
import { z } from 'zod';
import { hasDuplicates, SlugSchema, TextSchema } from './common.js';

export const RagEvaluationCaseSchema = z.strictObject({
  /** Asked as a trainer would ask it: in other words than the section, or the score proves nothing. */
  question: TextSchema,
  expectedMaterialId: SlugSchema,
  /** The `id` of the section, within the expected material. */
  expectedSection: SlugSchema,
});
export type RagEvaluationCase = z.infer<typeof RagEvaluationCaseSchema>;

/** The whole set: a question asked twice would count twice in the score. */
export const RagEvaluationSetSchema = z
  .array(RagEvaluationCaseSchema)
  .min(1)
  .refine((cases) => !hasDuplicates(cases.map(({ question }) => question)), {
    error: 'Duplicate questions',
  });
