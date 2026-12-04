// Reads the course materials and the teaching method cards of data/, removes the invisible
// characters of every string, then validates them against the template (Zod). main.ts checks every
// file, then every token count, before writing anything.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  CourseMaterialSchema,
  hasDuplicates,
  TeachingMethodSchema,
  type CourseMaterial,
  type TeachingMethod,
} from '@tandem/schemas';
import { parseJsonFile } from '@tandem/schemas/files';
import { removeInvisibleCharactersDeep } from '@tandem/untrusted-content';
import { z } from 'zod';

const DATA_DIR = join(import.meta.dirname, '..', '..', '..', 'data');
export const COURSE_MATERIALS_DIR = join(DATA_DIR, 'course-materials');
export const TEACHING_METHODS_FILE = join(DATA_DIR, 'teaching-methods.json');

/**
 * Cleaning before Zod (ADR-0005): what is validated, counted in tokens and hashed is exactly what
 * reaches a prompt, and a text made only of invisible characters becomes empty, which Zod refuses.
 */
export function loadCourseMaterials(dir: string): CourseMaterial[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) =>
      parseJsonFile(CourseMaterialSchema, join(dir, name), removeInvisibleCharactersDeep),
    );
}

/**
 * The catalogue replaces the whole index: an empty file would wipe it, and two cards sharing a code
 * would silently keep only the last one.
 */
const CatalogueSchema = z
  .array(TeachingMethodSchema)
  .min(1)
  .refine((methods) => !hasDuplicates(methods.map((method) => method.code)), {
    error: 'Duplicate teaching method codes',
  });

export function loadTeachingMethods(file: string): TeachingMethod[] {
  return parseJsonFile(CatalogueSchema, file, removeInvisibleCharactersDeep);
}
