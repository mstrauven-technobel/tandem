/// <reference types="node" />
// Reads and validates the hand-written JSON files of data/ (seed and indexer). A subpath of its own
// (`@tandem/schemas/files`): it uses node:fs, so it must stay out of the entry the web app imports.
import { readFileSync } from 'node:fs';
import { z } from 'zod';

// Every error names its file: with several files, the name is the first clue.

export function parseJsonValue<T>(schema: z.ZodType<T>, file: string, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`${file} is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/**
 * `prepare` runs between JSON.parse and Zod: the indexer and the seed pass
 * `removeInvisibleCharactersDeep` (ADR-0005), so that Zod validates the cleaned text. Passed in
 * rather than imported: this package stays free of the guardrails it does not need.
 */
export function parseJsonFile<T>(
  schema: z.ZodType<T>,
  file: string,
  prepare: (json: unknown) => unknown = (json) => json,
): T {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${(error as Error).message}`, { cause: error });
  }
  try {
    json = prepare(json);
  } catch (error) {
    throw new Error(`${file} is invalid: ${(error as Error).message}`, { cause: error });
  }
  return parseJsonValue(schema, file, json);
}
