// Reads the hand-written data of `data/` and validates every file with the shared Zod schemas.
// Nothing reaches the database before the whole data set is valid.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CompetencySchema,
  CourseMaterialSchema,
  GroupPersonaSchema,
  TeachingMethodSchema,
  TrainerSchema,
  TrainingSchema,
  type Competency,
  type CourseMaterial,
  type GroupPersona,
  type TeachingMethod,
  type Trainer,
  type Training,
} from '@tandem/schemas';
import { z } from 'zod';

/** The `data/` folder at the root of the repository. */
export const DATA_DIR = join(import.meta.dirname, '..', '..', '..', '..', 'data');

export interface SeedData {
  trainings: Training[];
  competencies: Competency[];
  teachingMethods: TeachingMethod[];
  courseMaterials: CourseMaterial[];
  trainers: Trainer[];
  /** Validated only: personas have no table in V1. */
  personas: GroupPersona[];
}

// Every error names its file: with several files, the name is the first clue.

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${(error as Error).message}`, { cause: error });
  }
}

function parseFile<T>(schema: z.ZodType<T>, file: string): T {
  return parseValue(schema, file, readJson(file));
}

function parseValue<T>(schema: z.ZodType<T>, file: string, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`${file} is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/**
 * The trainer id is generated here, like the server will do (never typed in a file): the file
 * holds everything but the id, and the full trainer is then validated with `TrainerSchema`.
 */
function parseTrainers(file: string): Trainer[] {
  const records = parseFile(z.array(z.record(z.string(), z.unknown())), file);
  return records.map((record, index) => {
    if ('trainerId' in record) {
      throw new Error(`${file} is invalid: trainer ${index} sets its own trainerId`);
    }
    return parseValue(TrainerSchema, file, { ...record, trainerId: randomUUID() });
  });
}

/**
 * The database checks the other references (foreign keys), and `CourseMaterialSchema` keeps the
 * section codes among the material's competencies. Personas are not stored: checked here.
 */
function checkPersonaCompetencies(personas: GroupPersona[], competencies: Competency[]): void {
  const known = new Set(competencies.map((competency) => competency.code));
  for (const persona of personas) {
    for (const { code } of persona.profile.competencies) {
      if (!known.has(code)) {
        throw new Error(`Persona ${persona.id} refers to the unknown competency ${code}`);
      }
    }
  }
}

export function loadSeedData(dataDir: string): SeedData {
  const materialsDir = join(dataDir, 'course-materials');
  const courseMaterials = readdirSync(materialsDir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => parseFile(CourseMaterialSchema, join(materialsDir, name)));

  const data: SeedData = {
    trainings: parseFile(z.array(TrainingSchema), join(dataDir, 'trainings.json')),
    competencies: parseFile(z.array(CompetencySchema), join(dataDir, 'competencies.json')),
    teachingMethods: parseFile(
      z.array(TeachingMethodSchema),
      join(dataDir, 'teaching-methods.json'),
    ),
    courseMaterials,
    trainers: parseTrainers(join(dataDir, 'trainers.json')),
    personas: parseFile(z.array(GroupPersonaSchema), join(dataDir, 'personas.json')),
  };
  checkPersonaCompetencies(data.personas, data.competencies);
  return data;
}
