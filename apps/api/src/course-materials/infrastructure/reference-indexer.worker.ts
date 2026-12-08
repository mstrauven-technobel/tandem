// Indexes the pages of an imported document in a worker thread (ADR-0005, second revision of
// 2026-12-07): cutting and embedding keep a thread busy for seconds, here they never pause the API,
// and the API can stop them at any time. The worker opens its own model and its own ChromaDB
// connection, then runs the same indexing as the tests. Started with tsx: it imports our packages
// in .ts (ADR-0008).
import { type MessagePort, parentPort, workerData } from 'node:worker_threads';
import { createLocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore } from '@tandem/vector-store';
import {
  indexReferencePages,
  type ReferenceIndexing,
  type ReferenceIndexingResult,
} from '../application/index-reference-pages.js';
import {
  DocumentExtractionError,
  type DocumentExtractionErrorCode,
} from '../domain/document-extraction.js';

/** What the API gives the worker when it starts it. */
export interface IndexerInput {
  indexing: ReferenceIndexing;
  maxChunks: number;
  /** Empty for the application; the integration tests set it, to never touch the real index. */
  collectionPrefix: string;
}

/** What the worker tells the API, once: one message, then the API stops it. */
export type IndexerMessage =
  | { kind: 'done'; result: ReferenceIndexingResult }
  /** A closed code of ADR-0005 (`TOO_MUCH_TEXT`): the document is to blame. */
  | { kind: 'refused'; code: DocumentExtractionErrorCode }
  /** The name of the error only: its message may quote the text of the document. */
  | { kind: 'failed'; errorName: string };

async function index(
  port: MessagePort,
  { indexing, maxChunks, collectionPrefix }: IndexerInput,
): Promise<void> {
  const send = (message: IndexerMessage): void => port.postMessage(message);
  try {
    const embedder = await createLocalEmbedder();
    const vectorStore = await createChromaVectorStore({ embedder, collectionPrefix });
    const result = await indexReferencePages(indexing, {
      vectorStore,
      countPassageTokens: (text) => embedder.countPassageTokens(text),
      limits: { maxChunks },
    });
    send({ kind: 'done', result });
  } catch (error) {
    if (error instanceof DocumentExtractionError) send({ kind: 'refused', code: error.code });
    else send({ kind: 'failed', errorName: error instanceof Error ? error.name : 'unknown' });
  }
}

// Only when started as a worker: importing the file for its types runs nothing.
if (parentPort) void index(parentPort, workerData as IndexerInput);
