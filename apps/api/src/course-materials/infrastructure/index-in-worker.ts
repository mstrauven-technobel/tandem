// The indexing of an imported document, run in a worker per import (reference-indexer.worker.ts,
// ADR-0005, second revision of 2026-12-07). Provided to the use case under INDEX_REFERENCE_PAGES:
// the use case does not know which thread indexes, the tests call `indexReferencePages` directly.
import { Worker } from 'node:worker_threads';
import { Logger } from '@nestjs/common';
import type { IndexReferencePages } from '../application/index-reference-pages.js';
import { DocumentExtractionError, type DocumentLimits } from '../domain/document-extraction.js';
import type { IndexerInput, IndexerMessage } from './reference-indexer.worker.js';

const INDEXER_FILE = new URL('./reference-indexer.worker.ts', import.meta.url);

export interface WorkerIndexingOptions {
  limits: Pick<DocumentLimits, 'maxChunks' | 'indexingTimeoutMs'>;
  /** Only the integration tests set it: throwaway collections, never the real index. */
  collectionPrefix?: string;
}

const logger = new Logger('ReferenceIndexer');

export function indexInWorker({
  limits,
  collectionPrefix = '',
}: WorkerIndexingOptions): IndexReferencePages {
  return (indexing) =>
    new Promise((resolve, reject) => {
      const input: IndexerInput = { indexing, maxChunks: limits.maxChunks, collectionPrefix };
      const indexer = new Worker(INDEXER_FILE, {
        workerData: input,
        // tsx, unlike the PDF reader: the worker imports our packages in .ts (ADR-0008). No other
        // variable, so no secret; without this one, tsx would write its cache into a folder named
        // "undefined".
        execArgv: ['--import', 'tsx'],
        env: { TSX_DISABLE_CACHE: '1' },
        // No console: nothing of the document reaches the logs.
        stdout: true,
        stderr: true,
      });
      indexer.stdout.resume();
      indexer.stderr.resume();

      // A real timer: the API thread stays free while the worker indexes, so it fires on time.
      const timer = setTimeout(
        () => fail(new DocumentExtractionError('TIMEOUT')),
        limits.indexingTimeoutMs,
      );
      let settled = false;

      // Every way out goes through here once. The worker is stopped BEFORE the outcome is told: the
      // compensation of the use case (removing the chunks) never runs while it can still send some.
      const finish = (outcome: () => void): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        void indexer
          .terminate()
          .catch(() => undefined)
          .then(outcome);
      };
      const fail = (error: Error): void => finish(() => reject(error));

      indexer.on('message', (message: IndexerMessage) => {
        switch (message.kind) {
          case 'done':
            finish(() => resolve(message.result));
            break;
          case 'refused':
            fail(new DocumentExtractionError(message.code));
            break;
          case 'failed':
            // A bug or ChromaDB unreachable, not the document: the name only (A09), no detail out.
            logger.error(`The indexing worker failed: ${message.errorName}`);
            fail(new Error('The indexing failed'));
            break;
        }
      });
      indexer.on('error', () => fail(new Error('The indexing worker stopped unexpectedly')));
      // Gone without a message (an error has already settled the promise otherwise).
      indexer.on('exit', () => fail(new Error('The indexing worker stopped before the end')));
    });
}
