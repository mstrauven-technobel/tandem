// Runs the contract against the real ChromaDB and the real model (npm run test:integration).
// Needs `docker compose up -d` and the downloaded model; left out of `npm test`.
// Works in throwaway collections, deleted at the end: the real index is never touched.
import { randomUUID } from 'node:crypto';
import { ChromaClient } from 'chromadb';
import { afterAll, describe } from 'vitest';
import { createLocalEmbedder } from '@tandem/embeddings';
import {
  CHROMA_HOST,
  CHROMA_PORT,
  COURSE_MATERIALS_COLLECTION,
  createChromaVectorStore,
  REFERENCE_DOCUMENTS_COLLECTION,
  TEACHING_METHODS_COLLECTION,
} from './chroma-vector-store.js';
import { describeVectorStoreContract } from './vector-store.contract.js';

const collectionPrefix = `test_${randomUUID()}_`;

describe('ChromaVectorStore', () => {
  describeVectorStoreContract(async () =>
    createChromaVectorStore({ embedder: await createLocalEmbedder(), collectionPrefix }),
  );

  afterAll(async () => {
    const client = new ChromaClient({ host: CHROMA_HOST, port: CHROMA_PORT, ssl: false });
    for (const name of [
      COURSE_MATERIALS_COLLECTION,
      TEACHING_METHODS_COLLECTION,
      REFERENCE_DOCUMENTS_COLLECTION,
    ]) {
      await client.deleteCollection({ name: collectionPrefix + name });
    }
  });
});
