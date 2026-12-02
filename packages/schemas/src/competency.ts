import { z } from 'zod';
import { CompetencyCodeSchema, TextSchema, TrainingCodeSchema, uniqueArray } from './common.js';

export const TrainingSchema = z.strictObject({ code: TrainingCodeSchema, label: TextSchema });
export type Training = z.infer<typeof TrainingSchema>;

export const CompetencySchema = z
  .strictObject({
    code: CompetencyCodeSchema,
    trainingCode: TrainingCodeSchema,
    label: TextSchema,
    /** Index = level: 0 (none) to 3 (mastery). */
    levelDescriptions: z.tuple([TextSchema, TextSchema, TextSchema, TextSchema]),
    prerequisites: uniqueArray(CompetencyCodeSchema),
  })
  .refine((competency) => competency.code.startsWith(`${competency.trainingCode}-`), {
    error: 'The code must start with its training, e.g. DEV-LOOPS for DEV',
    path: ['code'],
  })
  .refine((competency) => !competency.prerequisites.includes(competency.code), {
    error: 'A competency cannot be its own prerequisite',
    path: ['prerequisites'],
  });
export type Competency = z.infer<typeof CompetencySchema>;
