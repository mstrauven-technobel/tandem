// VectorStore adapter for ChromaDB (compose.yaml). The vectors are computed here, on this machine,
// by @tandem/embeddings: ChromaDB only stores them and searches the closest ones.
import { ChromaClient, type Collection, type Metadata, type Where } from 'chromadb';
import { EMBEDDING_BATCH_SIZE, type LocalEmbedder } from '@tandem/embeddings';
import { TeachingMethodSchema, type TeachingMethod } from '@tandem/schemas';
import {
  chunkId,
  referenceChunkId,
  referenceChunkText,
  teachingMethodText,
  textToEmbed,
  type IndexedReferenceChunk,
  type IndexedSection,
  type ReferenceChunkFilter,
  type ReferenceChunkSearchResult,
  type SectionSearchFilter,
  type SectionSearchResult,
  type TeachingMethodFilter,
  type TeachingMethodSearchResult,
  type VectorStore,
} from './vector-store.js';

export const COURSE_MATERIALS_COLLECTION = 'course_materials';
export const TEACHING_METHODS_COLLECTION = 'teaching_methods';
/** Not exposed by the MCP server (ADR-0005): only the API reads it. */
export const REFERENCE_DOCUMENTS_COLLECTION = 'reference_documents';

/** Where compose.yaml publishes ChromaDB. */
export const CHROMA_HOST = '127.0.0.1';
export const CHROMA_PORT = 8000;

export interface ChromaVectorStoreOptions {
  embedder: LocalEmbedder;
  host?: string;
  port?: number;
  /** Put before every collection name. Only the integration test sets it, to never touch the real index. */
  collectionPrefix?: string;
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

/**
 * A card's `suitedFor`, flattened: ChromaDB metadata cannot nest objects. The schema requires at
 * least one goal, participation and heterogeneity value, so no array is ever empty.
 */
const toMethodMetadata = ({ code, goals, suitedFor }: TeachingMethod): Metadata => ({
  code,
  goals: [...goals],
  participation: [...suitedFor.participation],
  heterogeneity: [...suitedFor.heterogeneity],
  groupSizeMin: suitedFor.groupSize.min,
  groupSizeMax: suitedFor.groupSize.max,
});

/** The metadata stored with each chunk of an imported document (ADR-0005). */
interface ReferenceChunkMetadata extends Metadata {
  documentId: string;
  page: number;
  flagged: boolean;
  trainingCode: string;
  owner: string;
  confidentiality: string;
}

const toReferenceMetadata = (chunk: IndexedReferenceChunk): ReferenceChunkMetadata => ({
  documentId: chunk.documentId,
  page: chunk.page,
  flagged: chunk.flagged,
  trainingCode: chunk.trainingCode,
  owner: chunk.owner,
  confidentiality: chunk.confidentiality,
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

/** Same rule as the fake. */
const toReferenceWhere = (filter: ReferenceChunkFilter): Where =>
  combine('$and', [
    { trainingCode: filter.trainingCode },
    ...(filter.documentId === undefined ? [] : [{ documentId: filter.documentId }]),
  ]);

/** Same rule as the fake. No criterion: no `where` at all (ChromaDB refuses an empty one). */
const toMethodWhere = (filter: TeachingMethodFilter): Where | undefined => {
  const conditions: Where[] = [];
  if (filter.goal !== undefined) conditions.push({ goals: { $contains: filter.goal } });
  if (filter.participation !== undefined) {
    conditions.push({ participation: { $contains: filter.participation } });
  }
  if (filter.heterogeneity !== undefined) {
    conditions.push({ heterogeneity: { $contains: filter.heterogeneity } });
  }
  if (filter.groupSize !== undefined) {
    conditions.push({ groupSizeMin: { $lte: filter.groupSize } });
    conditions.push({ groupSizeMax: { $gte: filter.groupSize } });
  }
  return conditions.length === 0 ? undefined : combine('$and', conditions);
};

/** Opens (or creates) a collection, and checks that it compares vectors by cosine distance. */
async function openCollection(
  client: ChromaClient,
  name: string,
  address: string,
): Promise<Collection> {
  let collection: Collection;
  try {
    collection = await client.getOrCreateCollection({
      name,
      // Our vectors are normalized: cosine distance. No embedding function: we send the vectors.
      configuration: { hnsw: { space: 'cosine' } },
      embeddingFunction: null,
    });
  } catch (error) {
    throw new Error(
      `Cannot open the ChromaDB collection ${name} at ${address} (is docker compose up -d running?)`,
      { cause: error },
    );
  }

  // getOrCreateCollection keeps an existing collection as it is: one created with another distance
  // would make every score wrong without any error. Never deleted here: that is the dev's call.
  const space = collection.configuration.hnsw?.space;
  if (space !== 'cosine') {
    throw new Error(
      `The ChromaDB collection ${name} uses the ${space} distance, not cosine: delete it, then index again`,
    );
  }
  return collection;
}

export async function createChromaVectorStore({
  embedder,
  host = CHROMA_HOST,
  port = CHROMA_PORT,
  collectionPrefix = '',
}: ChromaVectorStoreOptions): Promise<VectorStore> {
  const client = new ChromaClient({ host, port, ssl: false });
  const address = `${host}:${port}`;
  const materialCollection = await openCollection(
    client,
    collectionPrefix + COURSE_MATERIALS_COLLECTION,
    address,
  );
  const methodCollection = await openCollection(
    client,
    collectionPrefix + TEACHING_METHODS_COLLECTION,
    address,
  );
  const referenceCollection = await openCollection(
    client,
    collectionPrefix + REFERENCE_DOCUMENTS_COLLECTION,
    address,
  );

  return {
    async indexSections(sections) {
      if (sections.length === 0) return;
      await materialCollection.upsert({
        ids: sections.map(chunkId),
        embeddings: await embedder.embedPassages(sections.map(textToEmbed)),
        metadatas: sections.map(toMetadata),
        documents: sections.map((section) => section.content),
      });
    },

    async searchSections(query, filter, limit) {
      const result = await materialCollection.query<ChunkMetadata>({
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
      await materialCollection.delete({
        where: { $and: [{ materialId }, { version: { $ne: keptVersion } }] },
      });
    },

    async replaceTeachingMethods(methods) {
      if (methods.length > 0) {
        await methodCollection.upsert({
          ids: methods.map((method) => method.code),
          embeddings: await embedder.embedPassages(methods.map(teachingMethodText)),
          metadatas: methods.map(toMethodMetadata),
          // The whole card, read back after the search (ADR-0004): no other table holds it.
          documents: methods.map((method) => JSON.stringify(method)),
        });
      }
      const kept = new Set(methods.map((method) => method.code));
      const { ids } = await methodCollection.get({ include: [] });
      const removed = ids.filter((id) => !kept.has(id));
      if (removed.length > 0) await methodCollection.delete({ ids: removed });
    },

    async searchTeachingMethods(query, filter, limit) {
      const result = await methodCollection.query({
        queryEmbeddings: [await embedder.embedQuery(query)],
        nResults: limit,
        where: toMethodWhere(filter),
        include: ['documents', 'distances'],
      });

      return result.rows()[0]!.map((row): TeachingMethodSearchResult => {
        if (row.document == null || row.distance == null) {
          throw new Error(`Incomplete teaching method in ChromaDB: ${row.id}`);
        }
        // Validated again on the way out: what goes to the prompt must match the template.
        return {
          method: TeachingMethodSchema.parse(JSON.parse(row.document)),
          score: 1 - row.distance,
        };
      });
    },

    async indexReferenceChunks(chunks) {
      // An imported PDF can give thousands of chunks: each batch is embedded then sent, so that
      // neither the vectors of the whole document nor one huge request are held at once.
      for (let start = 0; start < chunks.length; start += EMBEDDING_BATCH_SIZE) {
        const batch = chunks.slice(start, start + EMBEDDING_BATCH_SIZE);
        await referenceCollection.upsert({
          ids: batch.map(referenceChunkId),
          embeddings: await embedder.embedPassages(batch.map(referenceChunkText)),
          metadatas: batch.map(toReferenceMetadata),
          documents: batch.map((chunk) => chunk.content),
        });
      }
    },

    async removeReferenceDocument(documentId) {
      await referenceCollection.delete({ where: { documentId } });
    },

    async searchReferenceChunks(query, filter, limit) {
      const result = await referenceCollection.query<ReferenceChunkMetadata>({
        queryEmbeddings: [await embedder.embedQuery(query)],
        nResults: limit,
        where: toReferenceWhere(filter),
        include: ['metadatas', 'documents', 'distances'],
      });

      return result.rows()[0]!.map((row): ReferenceChunkSearchResult => {
        if (!row.metadata || row.document == null || row.distance == null) {
          throw new Error(`Incomplete reference chunk in ChromaDB: ${row.id}`);
        }
        return {
          documentId: row.metadata.documentId,
          page: row.metadata.page,
          flagged: row.metadata.flagged,
          content: row.document,
          score: 1 - row.distance,
        };
      });
    },
  };
}
