// Gathering and saving shared by the generations (ADR-0006): the same search of the course materials
// and the same source rows, so a card and a plan cite and store their sources in one way.
import type { GenerationSource, TrainingCode } from '@tandem/schemas';
import type { VectorStore } from '@tandem/vector-store';
import type { CourseMaterialsService } from '../../course-materials/course-materials.service.js';
import { isSameSource } from '../domain/generation-sources.js';
import type { MaterialExcerpt } from './build-teaching-method-prompt.js';

/** The closest sections of the training, in their current version only (CA7). */
export async function searchCurrentSections(
  vectorStore: VectorStore,
  materials: CourseMaterialsService,
  query: { notion: string; trainingCode: TrainingCode },
  limit: number,
): Promise<MaterialExcerpt[]> {
  const results = await vectorStore.searchSections(
    query.notion,
    { trainingCode: query.trainingCode },
    limit,
  );
  const current = await materials.currentVersions(results.map((r) => r.materialId));
  return results
    .filter((result) => current.get(result.materialId) === result.version)
    .map(({ materialId, version, sectionId, content }) => ({
      materialId,
      version,
      sectionId,
      content,
    }));
}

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
