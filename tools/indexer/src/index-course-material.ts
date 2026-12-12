// Indexes one course material (CA6), or a new version of it (CA7): token check, SQLite version,
// ChromaDB chunks. Used by `npm run index` now, and by the API's import screen later (n° 21).
import { createHash } from 'node:crypto';
import type { PrismaClient } from '@tandem/db';
import { MAX_TOKENS } from '@tandem/embeddings';
import type { CourseMaterial, CourseMaterialSection } from '@tandem/schemas';
import { textToEmbed, type IndexedSection, type VectorStore } from '@tandem/vector-store';
import { checkNoInvisibleCharacters } from './check-cleaned.js';

export interface CourseMaterialIndexerDependencies {
  prisma: PrismaClient;
  vectorStore: VectorStore;
  /** `LocalEmbedder.countPassageTokens`; the tests pass a simpler counter. */
  countPassageTokens: (text: string) => number;
}

/** What happened, for the CLI output. */
export type IndexOutcome = 'CREATED' | 'NEW_VERSION' | 'REINDEXED';

/** One chunk per section (ADR-0004), with the material's metadata. */
const toIndexedSection = (
  material: CourseMaterial,
  section: CourseMaterialSection,
): IndexedSection => ({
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
});

export const toIndexedSections = (material: CourseMaterial): IndexedSection[] =>
  material.sections.map((section) => toIndexedSection(material, section));

/**
 * Refuses, never truncates (ADR-0004): above MAX_TOKENS the model would silently drop the end of
 * the text. The exercise solution is not embedded but goes to the LLM with its section: same
 * limit, counted like a passage (a few tokens too many, on the safe side).
 */
export function checkCourseMaterialTokens(
  material: CourseMaterial,
  countPassageTokens: (text: string) => number,
): void {
  for (const section of material.sections) {
    const texts = [textToEmbed(toIndexedSection(material, section))];
    if (section.kind === 'EXERCISE') texts.push(section.solution);
    for (const text of texts) {
      const tokens = countPassageTokens(text);
      if (tokens > MAX_TOKENS) {
        throw new Error(
          `${material.id}, section ${section.id}: ${tokens} tokens, over the ${MAX_TOKENS} the model reads. Split the section.`,
        );
      }
    }
  }
}

/**
 * SHA-256 of the material as validated by Zod: the keys come out in the schema's order, so
 * reordering the keys of the JSON file does not change the fingerprint.
 */
export const contentHash = (material: CourseMaterial): string =>
  createHash('sha256').update(JSON.stringify(material)).digest('hex');

/**
 * Zod checks the shape of the codes, the database their existence. Checked before ChromaDB is
 * written: a foreign key failing afterwards would leave chunks that no run could ever clean up.
 */
async function checkReferences(material: CourseMaterial, prisma: PrismaClient): Promise<void> {
  const training = await prisma.training.findUnique({ where: { code: material.trainingCode } });
  if (!training) {
    throw new Error(
      `${material.id}: unknown training ${material.trainingCode} (seed the database first: npm run seed -w packages/db)`,
    );
  }
  // The schema keeps every section code among these two lists.
  const codes = [...material.targetCompetencies, ...material.prerequisiteCompetencies];
  const known = await prisma.competency.findMany({
    where: { code: { in: codes } },
    select: { code: true },
  });
  const missing = codes.filter((code) => !known.some((competency) => competency.code === code));
  if (missing.length > 0) {
    throw new Error(`${material.id}: unknown competencies ${missing.join(', ')}`);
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

const newVersion = (material: CourseMaterial) => ({
  version: material.version,
  templateVersion: material.templateVersion,
  contentHash: contentHash(material),
  content: material,
  competencies: { create: competencyRows(material) },
});

/**
 * Version rules: unknown material → created; higher version → new version (the old ones stay in
 * SQLite for the plans that cite them); same version and same content → chunks rebuilt only (after
 * a ChromaDB reset or a model change), and the stored material filled if it was missing; same
 * version with another content, or lower version → refused. A version number always means one content, in SQLite and in ChromaDB (CA9).
 *
 * Write order: SQLite and ChromaDB share no transaction. Everything is checked first, then the new
 * chunks are written, then the version in SQLite, then the old chunks are removed: whatever step
 * fails, the previous version can still be found, and running the command again repairs the rest.
 */
export async function indexCourseMaterial(
  material: CourseMaterial,
  { prisma, vectorStore, countPassageTokens }: CourseMaterialIndexerDependencies,
): Promise<IndexOutcome> {
  checkNoInvisibleCharacters(material, material.id);
  checkCourseMaterialTokens(material, countPassageTokens);
  await checkReferences(material, prisma);

  const existing = await prisma.courseMaterial.findUnique({
    where: { id: material.id },
    include: { versions: { where: { version: material.version } } },
  });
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
  const sameVersion = existing?.versions[0];
  if (sameVersion && sameVersion.contentHash !== contentHash(material)) {
    throw new Error(
      `${material.id}: version ${material.version} is already indexed with another content. Increase the version.`,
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
        versions: { create: newVersion(material) },
      },
    });
    outcome = 'CREATED';
  } else if (!sameVersion) {
    await prisma.courseMaterial.update({
      where: { id: material.id },
      data: {
        title: material.title,
        module: material.module,
        currentVersion: material.version,
        versions: { create: newVersion(material) },
      },
    });
    outcome = 'NEW_VERSION';
  } else {
    // Indexed before the content column existed: filled once (the trigger allows nothing else).
    // The fingerprint checked above proves it is the same material. The only place that fills it:
    // any other writer would have to check the fingerprint first (the trigger cannot).
    if (sameVersion.content === null) {
      await prisma.materialVersion.update({
        where: { id: sameVersion.id },
        data: { content: material },
      });
    }
    outcome = 'REINDEXED';
  }

  await vectorStore.removeOtherVersions(material.id, material.version);
  return outcome;
}
