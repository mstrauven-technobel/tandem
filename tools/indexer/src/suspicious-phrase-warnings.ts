// Warnings on the phrases that try to give the LLM orders (ADR-0005): a signal in the command
// output, never a refusal nor a `flagged` metadata in V1. The files of data/ are written by hand:
// the dev reads the warning and fixes the file.
import type { CourseMaterial, TeachingMethod } from '@tandem/schemas';
import { findSuspiciousPhrases } from '@tandem/untrusted-content';

/** Every string of a value, at any depth: a new field of the template is checked without a change here. */
function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (typeof value === 'object' && value !== null)
    return Object.values(value).flatMap(collectStrings);
  return [];
}

/**
 * Searched string by string, so that the end of one field and the start of the next never make a
 * phrase together. Each phrase once, in the order it is first found.
 */
function phrasesIn(value: unknown): string[] {
  return [...new Set(collectStrings(value).flatMap(findSuspiciousPhrases))];
}

const warningIfAny = (where: string, phrases: string[]): string[] =>
  phrases.length > 0
    ? [`${where}: suspicious phrases (${phrases.join(', ')}), check the file`]
    : [];

/** One warning per section, plus one for the fields of the material itself (title, objectives…). */
export function courseMaterialWarnings(material: CourseMaterial): string[] {
  const { sections, ...fields } = material;
  return [
    ...warningIfAny(material.id, phrasesIn(fields)),
    ...sections.flatMap((section) =>
      warningIfAny(`${material.id}, section ${section.id}`, phrasesIn(section)),
    ),
  ];
}

/** One warning per card. */
export function teachingMethodWarnings(methods: TeachingMethod[]): string[] {
  return methods.flatMap((method) => warningIfAny(method.code, phrasesIn(method)));
}
