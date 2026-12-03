// VectorStore adapter for ChromaDB (compose.yaml). The vectors are computed here, on this machine,
// by @tandem/embeddings: ChromaDB only stores them and searches the closest ones.
import { ChromaClient, type Collection, type Metadata, type Where } from 'chromadb';
import type { LocalEmbedder } from '@tandem/embeddings';
import {
  chunkId,
  textToEmbed,
  type IndexedSection,
  type SectionSearchFilter,
  type SectionSearchResult,
  type VectorStore,
} from './vector-store.js';

export const COURSE_MATERIALS_COLLECTION = 'course_materials';

/** Where compose.yaml publishes ChromaDB. */
export const CHROMA_HOST = '127.0.0.1';
export const CHROMA_PORT = 8000;

export interface ChromaVectorStoreOptions {
  embedder: LocalEmbedder;
  host?: string;
  port?: number;
  /** Only the integration test changes it, to never touch the real index. */
  collectionName?: string;
}

/** The metadata stored with each chunk (ADR-0004). */
interface ChunkMetadata extends Metadata {
  materialId: string;
  version: number;
  sectionId: string;
  kind: IndexedSection['kind'];
  trainingCode: string;
  module: string;
  owner: string;
  confidentiality: string;
}

const toMetadata = (section: IndexedSection): ChunkMetadata => ({
  materialId: section.materialId,
  version: section.version,
  sectionId: section.sectionId,
  kind: section.kind,
  trainingCode: section.trainingCode,
  module: section.module,
  owner: section.owner,
  confidentiality: section.confidentiality,
  // ChromaDB refuses an empty array: the key is then left out (ADR-0004).
  ...(section.competencyCodes.length > 0 && { competencyCodes: [...section.competencyCodes] }),
});

/** ChromaDB refuses an `$and` or an `$or` with a single condition: that condition is used alone. */
const combine = (operator: '$and' | '$or', conditions: Where[]): Where => {
  if (conditions.length === 1) return conditions[0]!;
  return operator === '$and' ? { $and: conditions } : { $or: conditions };
};

/** The same filter rule as the fake, written as a ChromaDB `where` clause. */
const toWhere = (filter: SectionSearchFilter): Where => {
  const conditions: Where[] = [{ trainingCode: filter.trainingCode }];
  if (filter.module !== undefined) conditions.push({ module: filter.module });
  if (filter.competencyCodes !== undefined && filter.competencyCodes.length > 0) {
    const anyCompetency = filter.competencyCodes.map((code) => ({
      competencyCodes: { $contains: code },
    }));
    conditions.push(combine('$or', anyCompetency));
  }
  return combine('$and', conditions);
};

export async function createChromaVectorStore({
  embedder,
  host = CHROMA_HOST,
  port = CHROMA_PORT,
  collectionName = COURSE_MATERIALS_COLLECTION,
}: ChromaVectorStoreOptions): Promise<VectorStore> {
  const client = new ChromaClient({ host, port, ssl: false });

  let collection: Collection;
  try {
    collection = await client.getOrCreateCollection({
      name: collectionName,
      // Our vectors are normalized: cosine distance. No embedding function: we send the vectors.
      configuration: { hnsw: { space: 'cosine' } },
      embeddingFunction: null,
    });
  } catch (error) {
    throw new Error(
      `Cannot open the ChromaDB collection ${collectionName} at ${host}:${port} (is docker compose up -d running?)`,
      { cause: error },
    );
  }

  // getOrCreateCollection keeps an existing collection as it is: one created with another distance
  // would make every score wrong without any error. Never deleted here: that is the dev's call.
  const space = collection.configuration.hnsw?.space;
  if (space !== 'cosine') {
    throw new Error(
      `The ChromaDB collection ${collectionName} uses the ${space} distance, not cosine: delete it, then index again`,
    );
  }

  return {
    async indexSections(sections) {
      if (sections.length === 0) return;
      await collection.upsert({
        ids: sections.map(chunkId),
        embeddings: await embedder.embedPassages(sections.map(textToEmbed)),
        metadatas: sections.map(toMetadata),
        documents: sections.map((section) => section.content),
      });
    },

    async searchSections(query, filter, limit) {
      const result = await collection.query<ChunkMetadata>({
        queryEmbeddings: [await embedder.embedQuery(query)],
        nResults: limit,
        where: toWhere(filter),
        include: ['metadatas', 'documents', 'distances'],
      });

      // One query sent, so one row of results.
      return result.rows()[0]!.map((row): SectionSearchResult => {
        if (!row.metadata || row.document == null || row.distance == null) {
          throw new Error(`Incomplete chunk in ChromaDB: ${row.id}`);
        }
        return {
          materialId: row.metadata.materialId,
          version: row.metadata.version,
          sectionId: row.metadata.sectionId,
          kind: row.metadata.kind,
          content: row.document,
          // Cosine distance = 1 - cosine similarity.
          score: 1 - row.distance,
        };
      });
    },

    async removeOtherVersions(materialId, keptVersion) {
      await collection.delete({
        where: { $and: [{ materialId }, { version: { $ne: keptVersion } }] },
      });
    },
  };
}
