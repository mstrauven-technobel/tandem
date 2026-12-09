// Reads the hand-written data of `data/` and validates every file with the shared Zod schemas.
// Course materials are not seeded: the indexer stores and indexes them (npm run index -w tools/indexer).
// Nothing reaches the database before the whole data set is valid.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  CompetencySchema,
  GroupPersonaSchema,
  TeachingMethodSchema,
  TrainerSchema,
  TrainingSchema,
  type Competency,
  type GroupPersona,
  type TeachingMethod,
  type Trainer,
  type Training,
} from '@tandem/schemas';
import { parseJsonFile as parseFile, parseJsonValue as parseValue } from '@tandem/schemas/files';
import { removeInvisibleCharactersDeep } from '@tandem/untrusted-content';
import { z } from 'zod';

/** The `data/` folder at the root of the repository. */
export const DATA_DIR = join(import.meta.dirname, '..', '..', '..', '..', 'data');

export interface SeedData {
  trainings: Training[];
  competencies: Competency[];
  teachingMethods: TeachingMethod[];
  trainers: Trainer[];
  /** Validated only: personas have no table in V1. */
  personas: GroupPersona[];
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

export function loadSeedData(dataDir: string): SeedData {
  return {
    trainings: parseFile(z.array(TrainingSchema), join(dataDir, 'trainings.json')),
    competencies: parseFile(z.array(CompetencySchema), join(dataDir, 'competencies.json')),
    // The same cleaning as the indexer (ADR-0005): the name stored here is the one ChromaDB has.
    teachingMethods: parseFile(
      z.array(TeachingMethodSchema),
      join(dataDir, 'teaching-methods.json'),
      removeInvisibleCharactersDeep,
    ),
    trainers: parseTrainers(join(dataDir, 'trainers.json')),
    personas: parseFile(z.array(GroupPersonaSchema), join(dataDir, 'personas.json')),
  };
}
