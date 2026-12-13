// What a client outside the API may ask of the course materials and the competency framework: the
// MCP tools (n° 19) and, later, the API's own MCP client (n° 20). Validated at the boundary, before
// the VectorStore or the database is called. The `.describe()` texts are the only documentation the model gets.
import { z } from 'zod';
import { CompetencyCodeSchema, SlugSchema, TrainingCodeSchema } from './common.js';
import { SEARCH_QUERY_MIN_LENGTH } from './limits.js';

/** A question, in a few words to a few sentences. */
export const SEARCH_QUERY_MAX_LENGTH = 500;

/**
 * Twelve sections of at most 512 tokens each (ADR-0004) keep an answer small (OWASP LLM10): the
 * most a generation asks for, a lesson plan (ADR-0012).
 */
export const MAX_SEARCH_RESULTS = 12;

export const CourseMaterialSearchQuerySchema = z.strictObject({
  query: z
    .string()
    .trim()
    .min(SEARCH_QUERY_MIN_LENGTH)
    .max(SEARCH_QUERY_MAX_LENGTH)
    .describe('What to look for, in French, e.g. "boucle while qui ne se termine pas"'),
  trainingCode: TrainingCodeSchema.describe(
    'Training whose materials are searched: DEV (developer) or NET (network). A search never mixes trainings',
  ),
  module: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe('Only the materials of this module, as list_course_materials gives it'),
  competencyCodes: z
    .array(CompetencyCodeSchema)
    .max(20)
    .optional()
    .describe('Only the sections covering at least one of these competencies, e.g. ["DEV-LOOPS"]'),
  limit: z
    .int()
    .min(1)
    .max(MAX_SEARCH_RESULTS)
    .default(5)
    .describe('Maximum number of sections to return'),
});
export type CourseMaterialSearchQuery = z.infer<typeof CourseMaterialSearchQuerySchema>;

export const CourseMaterialListFilterSchema = z.strictObject({
  trainingCode: TrainingCodeSchema.optional().describe(
    'Only the materials of this training: DEV or NET. Omit it to list every material',
  ),
});
export type CourseMaterialListFilter = z.infer<typeof CourseMaterialListFilterSchema>;

export const CourseMaterialRequestSchema = z.strictObject({
  materialId: SlugSchema.describe(
    'Id of the material, as list_course_materials or search_course_materials gives it, e.g. "dev-loops"',
  ),
});
export type CourseMaterialRequest = z.infer<typeof CourseMaterialRequestSchema>;

/** A training has about 25 competencies: 50 codes is more than any real question needs. */
export const CompetencyRequestSchema = z.strictObject({
  trainingCode: TrainingCodeSchema.describe('Training whose competencies are read: DEV or NET'),
  codes: z
    .array(CompetencyCodeSchema)
    .max(50)
    .optional()
    .describe('Only these competencies, e.g. ["DEV-LOOPS"]. Omit it to read the whole framework'),
});
export type CompetencyRequest = z.infer<typeof CompetencyRequestSchema>;

/**
 * A section found by search_course_materials, as data (`structuredContent`) for a client that
 * cites its sources, like the API (n° 20). The content is raw: the client frames it itself.
 */
export const FoundSectionSchema = z.strictObject({
  materialId: SlugSchema,
  version: z.int().min(1),
  sectionId: SlugSchema,
  content: z.string(),
});
export type FoundSection = z.infer<typeof FoundSectionSchema>;

export const CourseMaterialSearchResultSchema = z.strictObject({
  sections: z.array(FoundSectionSchema).max(MAX_SEARCH_RESULTS),
});
