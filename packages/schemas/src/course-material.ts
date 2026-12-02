// Course material template, version 1.0 (ADR-0004): typed sections, one section = one indexed chunk.
// Strict objects: a misspelt key in hand-written data is an error, not a silently dropped field.
import { z } from 'zod';
import {
  CompetencyCodeSchema,
  DurationMinSchema,
  SlugSchema,
  TextSchema,
  TrainingCodeSchema,
  uniqueArray,
} from './common.js';

/**
 * First size guard (ADR-0004). The indexer then counts the real tokens and refuses a section
 * over 512 tokens, because the embedding model would silently truncate it.
 */
export const SECTION_CONTENT_MAX_LENGTH = 1500;

const sectionBase = {
  id: SlugSchema,
  title: TextSchema,
  /** Markdown. */
  content: TextSchema.max(SECTION_CONTENT_MAX_LENGTH),
  competencyCodes: uniqueArray(CompetencyCodeSchema),
};

export const CourseMaterialSectionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ ...sectionBase, kind: z.literal('INTRODUCTION') }),
  z.strictObject({
    ...sectionBase,
    kind: z.literal('CONCEPT'),
    /** The label a lesson plan cites in `TheoryBlock.notions`. */
    notion: TextSchema,
  }),
  z.strictObject({
    ...sectionBase,
    kind: z.literal('EXERCISE'),
    /** Internal numbering, e.g. "Ex. 3.2": something an LLM cannot guess. */
    number: TextSchema,
    difficulty: z.int().min(1).max(3),
    durationMin: DurationMinSchema,
    solution: TextSchema,
  }),
  z.strictObject({ ...sectionBase, kind: z.literal('PITFALL') }),
  z.strictObject({ ...sectionBase, kind: z.literal('CONVENTION') }),
  z.strictObject({ ...sectionBase, kind: z.literal('SUMMARY') }),
]);
export type CourseMaterialSection = z.infer<typeof CourseMaterialSectionSchema>;

export const ConfidentialitySchema = z.enum(['PUBLIC', 'INTERNAL', 'CONFIDENTIAL']);
export type Confidentiality = z.infer<typeof ConfidentialitySchema>;

/** How a material version references a competency (`material_competencies.kind` in the database). */
export const MaterialCompetencyKindSchema = z.enum(['TARGET', 'PREREQUISITE']);
export type MaterialCompetencyKind = z.infer<typeof MaterialCompetencyKindSchema>;

export const CourseMaterialSchema = z
  .strictObject({
    id: SlugSchema,
    title: TextSchema,
    trainingCode: TrainingCodeSchema,
    module: TextSchema,
    version: z.int().positive(),
    templateVersion: z.literal('1.0'),
    /** An organization code, not a person's name: no personal data in a course material. */
    owner: z
      .string()
      .regex(/^[A-Z0-9_]+$/, { error: 'Expected an organization code like TECHNOBEL' }),
    confidentiality: ConfidentialitySchema,
    targetCompetencies: uniqueArray(CompetencyCodeSchema).min(1),
    prerequisiteCompetencies: uniqueArray(CompetencyCodeSchema),
    objectives: z.array(TextSchema).min(1),
    sections: z.array(CourseMaterialSectionSchema).min(1),
  })
  .superRefine((material, ctx) => {
    // A competency is either taught or assumed, never both.
    material.prerequisiteCompetencies.forEach((code, index) => {
      if (material.targetCompetencies.includes(code)) {
        ctx.addIssue({
          code: 'custom',
          message: `${code} is both a target and a prerequisite`,
          path: ['prerequisiteCompetencies', index],
        });
      }
    });

    // A material only covers competencies of its own training (same rule as a group profile).
    const fromOtherTraining = (code: string) => !code.startsWith(`${material.trainingCode}-`);
    const otherTrainingIssue = (code: string, path: (string | number)[]) =>
      ctx.addIssue({
        code: 'custom',
        message: `${code} is not a competency of the ${material.trainingCode} training`,
        path,
      });
    material.targetCompetencies.forEach((code, index) => {
      if (fromOtherTraining(code)) otherTrainingIssue(code, ['targetCompetencies', index]);
    });
    material.prerequisiteCompetencies.forEach((code, index) => {
      if (fromOtherTraining(code)) otherTrainingIssue(code, ['prerequisiteCompetencies', index]);
    });

    // The section codes filter the RAG search: they must be among the material's competencies,
    // which the database checks against the competency framework.
    const materialCodes = [...material.targetCompetencies, ...material.prerequisiteCompetencies];
    material.sections.forEach((section, sectionIndex) => {
      section.competencyCodes.forEach((code, index) => {
        if (!materialCodes.includes(code)) {
          ctx.addIssue({
            code: 'custom',
            message: `${code} is neither a target nor a prerequisite of this material`,
            path: ['sections', sectionIndex, 'competencyCodes', index],
          });
        }
      });
    });

    // The section id is part of the chunk id and of the evaluation set: it must be unique.
    const seen = new Set<string>();
    material.sections.forEach((section, index) => {
      if (seen.has(section.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate section id "${section.id}"`,
          path: ['sections', index, 'id'],
        });
      }
      seen.add(section.id);
    });
  });
export type CourseMaterial = z.infer<typeof CourseMaterialSchema>;
