// Source check common to every kind of generation (ADR-0006): a generation cites only the
// excerpts given to the LLM. A made-up source is not refused by Zod but reported here, so that
// the correction loop asks the LLM to fix it (OWASP LLM09).
import type { GenerationSource, ViolationLocation } from '@tandem/schemas';
import type { GenerationViolation } from './generation-violation.js';

/** Same section of the same version, or same page of the same document. */
export function isSameSource(a: GenerationSource, b: GenerationSource): boolean {
  if (a.kind === 'MATERIAL' && b.kind === 'MATERIAL') {
    return a.materialId === b.materialId && a.version === b.version && a.sectionId === b.sectionId;
  }
  if (a.kind === 'DOCUMENT' && b.kind === 'DOCUMENT') {
    return a.documentId === b.documentId && a.page === b.page;
  }
  return false;
}

/** One violation per cited source that is not among the provided excerpts. */
export function checkUnknownSources(
  cited: readonly GenerationSource[],
  provided: readonly GenerationSource[],
  location: ViolationLocation,
): GenerationViolation[] {
  return cited
    .filter((source) => !provided.some((excerpt) => isSameSource(source, excerpt)))
    .map((source) => ({
      rule: 'UNKNOWN_SOURCE' as const,
      message: `Source ${describeSource(source)} is not one of the excerpts you were given; cite only the sources of the <document> tags.`,
      location,
    }));
}

function describeSource(source: GenerationSource): string {
  return source.kind === 'MATERIAL'
    ? `"${source.materialId}" version ${source.version}, section "${source.sectionId}"`
    : `document "${source.documentId}", page ${source.page}`;
}
