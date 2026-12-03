// Indexes one course material (CA6), or a new version of it (CA7): token check, SQLite version,
// ChromaDB chunks. Used by `npm run index` now, and by the API's import screen later (n° 21).
import type { PrismaClient } from '@tandem/db';
import { MAX_TOKENS } from '@tandem/embeddings';
import type { CourseMaterial } from '@tandem/schemas';
import { textToEmbed, type IndexedSection, type VectorStore } from '@tandem/vector-store';

export interface IndexerDependencies {
  prisma: PrismaClient;
  vectorStore: VectorStore;
  /** `LocalEmbedder.countPassageTokens`; the tests pass a simpler counter. */
  countPassageTokens: (text: string) => number;
}

/** What happened, for the CLI output. */
export type IndexOutcome = 'CREATED' | 'NEW_VERSION' | 'REINDEXED';

/** One chunk per section (ADR-0004), with the material's metadata. */
export function toIndexedSections(material: CourseMaterial): IndexedSection[] {
  return material.sections.map((section) => ({
    materialId: material.id,
    materialTitle: material.title,
    version: material.version,
    sectionId: section.id,
    sectionTitle: section.title,
    kind: section.kind,
    trainingCode: material.trainingCode,
    module: material.module,
    competencyCodes: section.competencyCodes,
    owner: material.owner,
    confidentiality: material.confidentiality,
    content: section.content,
  }));
}

/**
 * Refuses, never truncates (ADR-0004): above MAX_TOKENS the model would silently drop the end of
 * the text. The exercise solution is not embedded but goes to the LLM with its section: same limit.
 */
function checkTokens(material: CourseMaterial, countPassageTokens: (text: string) => number): void {
  for (const [index, section] of toIndexedSections(material).entries()) {
    const source = material.sections[index]!;
    const texts = [textToEmbed(section), ...(source.kind === 'EXERCISE' ? [source.solution] : [])];
    for (const text of texts) {
      const tokens = countPassageTokens(text);
      if (tokens > MAX_TOKENS) {
        throw new Error(
          `${material.id}, section ${section.sectionId}: ${tokens} tokens, over the ${MAX_TOKENS} the model reads. Split the section.`,
        );
      }
    }
  }
}

const competencyRows = (material: CourseMaterial) => [
  ...material.targetCompetencies.map((competencyCode) => ({
    competencyCode,
    kind: 'TARGET' as const,
  })),
  ...material.prerequisiteCompetencies.map((competencyCode) => ({
    competencyCode,
    kind: 'PREREQUISITE' as const,
  })),
];

/**
 * Version rules: unknown material → created; higher version → new version (the old ones stay in
 * SQLite for the plans that cite them); same version → chunks rebuilt only (after a ChromaDB
 * reset or a model change); lower version → refused.
 *
 * Write order: SQLite and ChromaDB share no transaction. New chunks first, then the version in
 * SQLite, then removal of the old chunks: whatever step fails, the previous version can still be
 * found, and running the command again repairs the rest (same version → reindexed).
 */
export async function indexCourseMaterial(
  material: CourseMaterial,
  { prisma, vectorStore, countPassageTokens }: IndexerDependencies,
): Promise<IndexOutcome> {
  checkTokens(material, countPassageTokens);

  const existing = await prisma.courseMaterial.findUnique({ where: { id: material.id } });
  if (existing && material.version < existing.currentVersion) {
    throw new Error(
      `${material.id}: version ${material.version} is older than the current version ${existing.currentVersion}`,
    );
  }
  // The training is in every chunk's filter: moving a material to another training is not an update.
  if (existing && material.trainingCode !== existing.trainingCode) {
    throw new Error(
      `${material.id}: belongs to ${existing.trainingCode}, cannot move to ${material.trainingCode}`,
    );
  }

  await vectorStore.indexSections(toIndexedSections(material));

  let outcome: IndexOutcome;
  if (!existing) {
    await prisma.courseMaterial.create({
      data: {
        id: material.id,
        trainingCode: material.trainingCode,
        title: material.title,
        module: material.module,
        currentVersion: material.version,
        versions: {
          create: {
            version: material.version,
            templateVersion: material.templateVersion,
            competencies: { create: competencyRows(material) },
          },
        },
      },
    });
    outcome = 'CREATED';
  } else if (material.version > existing.currentVersion) {
    await prisma.courseMaterial.update({
      where: { id: material.id },
      data: {
        title: material.title,
        module: material.module,
        currentVersion: material.version,
        versions: {
          create: {
            version: material.version,
            templateVersion: material.templateVersion,
            competencies: { create: competencyRows(material) },
          },
        },
      },
    });
    outcome = 'NEW_VERSION';
  } else {
    outcome = 'REINDEXED';
  }

  await vectorStore.removeOtherVersions(material.id, material.version);
  return outcome;
}
