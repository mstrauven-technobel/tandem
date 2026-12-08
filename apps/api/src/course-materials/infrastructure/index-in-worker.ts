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
  /** The tests lower it; the application keeps `STOP_WAIT_MS`. */
  stopWaitMs?: number;
}

/**
 * How long the stop of a worker is awaited. `terminate()` waits for the worker to come back to
 * JavaScript, which a native computation (the model) may delay: the import, and its lock, are
 * never held longer than this.
 */
export const STOP_WAIT_MS = 5_000;

const logger = new Logger('ReferenceIndexer');

/** The worker stopped, or given up on after `waitMs`: never waits forever. */
async function stop(worker: Worker, waitMs: number): Promise<void> {
  let giveUp: NodeJS.Timeout | undefined;
  const stopped = await Promise.race([
    worker.terminate().then(
      () => true,
      () => true,
    ),
    new Promise<false>((done) => (giveUp = setTimeout(() => done(false), waitMs))),
  ]);
  clearTimeout(giveUp);
  if (!stopped) logger.error('The indexing worker did not stop in time');
}

export function indexInWorker({
  limits,
  collectionPrefix = '',
  stopWaitMs = STOP_WAIT_MS,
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
      // compensation of the use case (removing the chunks) never runs while the worker can still
      // send a request. A request ChromaDB has already received may still be applied after it.
      const finish = (outcome: () => void): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        void stop(indexer, stopWaitMs).then(outcome);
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
      // Thrown out of the worker (not started, uncaught error): its name and code only (A09).
      indexer.on('error', (error: Error & { code?: string }) => {
        logger.error(
          `The indexing worker stopped unexpectedly: ${error.name}${error.code ? ` (${error.code})` : ''}`,
        );
        fail(new Error('The indexing worker stopped unexpectedly'));
      });
      // Gone without a message. Also fired by our own stop, or after an error: logged only when
      // nothing has settled the promise yet.
      indexer.on('exit', (exitCode: number) => {
        if (!settled) logger.error(`The indexing worker stopped before the end (exit ${exitCode})`);
        fail(new Error('The indexing worker stopped before the end'));
      });
    });
}
