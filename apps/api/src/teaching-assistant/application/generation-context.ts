// Saving shared by the generations (ADR-0006): the same source rows, so a card and a plan store
// their sources in one way.
import type { GenerationSource } from '@tandem/schemas';
import { isSameSource } from '../domain/generation-sources.js';

/**
 * The rows of the two source tables (ADR-0006): only what was cited AND given to the LLM. An
 * unknown source stays a remaining error, never a row (it would point to nothing). A material
 * source is a version, not a section: two sections of one version make one row.
 */
export function sourceRows(
  cited: readonly GenerationSource[],
  provided: readonly GenerationSource[],
) {
  const kept = cited.filter((source) => provided.some((given) => isSameSource(source, given)));
  const versions = new Map<string, { materialId: string; version: number }>();
  const pages = new Map<string, { referenceDocumentId: string; page: number }>();
  for (const source of kept) {
    if (source.kind === 'MATERIAL') {
      const { materialId, version } = source;
      versions.set(`${materialId}:${version}`, { materialId, version });
    } else {
      const { documentId, page } = source;
      pages.set(`${documentId}:${page}`, { referenceDocumentId: documentId, page });
    }
  }
  return {
    materialSources: {
      // The version is found by its natural key (material, version), the foreign key of n° 5b.
      create: [...versions.values()].map((materialId_version) => ({
        materialVersion: { connect: { materialId_version } },
      })),
    },
    documentSources: { create: [...pages.values()] },
  };
}
