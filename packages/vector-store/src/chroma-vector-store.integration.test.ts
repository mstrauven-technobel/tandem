// Runs the contract against the real ChromaDB and the real model (npm run test:integration).
// Needs `docker compose up -d` and the downloaded model; left out of `npm test`.
// Works in a throwaway collection, deleted at the end: the real index is never touched.
import { randomUUID } from 'node:crypto';
import { ChromaClient } from 'chromadb';
import { afterAll, describe } from 'vitest';
import { createLocalEmbedder } from '@tandem/embeddings';
import { CHROMA_HOST, CHROMA_PORT, createChromaVectorStore } from './chroma-vector-store.js';
import { describeVectorStoreContract } from './vector-store.contract.js';

const collectionName = `test_${randomUUID()}`;

describe('ChromaVectorStore', () => {
  describeVectorStoreContract(async () =>
    createChromaVectorStore({ embedder: await createLocalEmbedder(), collectionName }),
  );

  afterAll(async () => {
    await new ChromaClient({ host: CHROMA_HOST, port: CHROMA_PORT, ssl: false }).deleteCollection({
      name: collectionName,
    });
  });
});
