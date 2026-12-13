import type { PrismaClient } from '@tandem/db';
import type { CourseMaterialSearchQuery, FoundSection } from '@tandem/schemas';
import { frameDocument } from '@tandem/untrusted-content';
import type { VectorStore } from '@tandem/vector-store';

export const NO_SECTION_FOUND =
  'No section of the course materials matches this search. Try other words, another module, or call list_course_materials to see the materials of the training.';

/**
 * The closest sections, in the current version of their material only (CA7): the index may still
 * hold an older version if a reindexing failed halfway. Each one is framed as untrusted content
 * (LLM01): the materials hold exercises written as orders, which the client must not follow.
 * The same sections come back as data too, raw, for a client that frames them itself (the API).
 */
export async function searchCourseMaterials(
  { prisma, vectorStore }: { prisma: PrismaClient; vectorStore: VectorStore },
  { query, trainingCode, module, competencyCodes, limit }: CourseMaterialSearchQuery,
): Promise<{ text: string; sections: FoundSection[] }> {
  const results = await vectorStore.searchSections(
    query,
    { trainingCode, module, competencyCodes },
    limit,
  );
  const materials = await prisma.courseMaterial.findMany({
    where: { id: { in: [...new Set(results.map((result) => result.materialId))] } },
    select: { id: true, currentVersion: true },
  });
  const currentVersion = new Map(materials.map(({ id, currentVersion }) => [id, currentVersion]));
  const current = results.filter(
    (result) => currentVersion.get(result.materialId) === result.version,
  );
  const sections = current.map(({ materialId, version, sectionId, content }) => ({
    materialId,
    version,
    sectionId,
    content,
  }));
  if (current.length === 0) return { text: NO_SECTION_FOUND, sections };

  // The source is built from identifiers only, never from a title: it is what the answer cites.
  const text = current
    .map(({ materialId, version, sectionId, kind, content }) => {
      const source = `${materialId}:${version}:${sectionId}`;
      return `Material ${materialId}, version ${version}, section ${sectionId} (${kind})\n${frameDocument(source, content)}`;
    })
    .join('\n\n');
  return { text, sections };
}
