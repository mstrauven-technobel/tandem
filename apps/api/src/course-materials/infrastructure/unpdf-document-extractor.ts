// Adapter of the DocumentExtractor port, V1 (ADR-0005): unpdf, a serverless build of PDF.js, run in
// a worker thread (pdf-reader.worker.ts) so that a trapped PDF can neither freeze the API nor run
// past its time limit.
import { Worker } from 'node:worker_threads';
import type {
  DocumentExtractor,
  ExtractedDocument,
  ExtractedPage,
} from '../application/document-extractor.js';
import {
  checkCopyAllowed,
  checkHasText,
  checkPageCount,
  checkPdfFile,
  checkTextLength,
  DOCUMENT_LIMITS,
  DocumentExtractionError,
  type DocumentLimits,
} from '../domain/document-extraction.js';
import type { ReaderCommand, ReaderInput, ReaderMessage } from './pdf-reader.worker.js';

// The .ts file, run as is by Node 24. Its path after the build is set when NestJS is wired.
const READER_FILE = new URL('./pdf-reader.worker.ts', import.meta.url);

/**
 * Every error the worker reports comes from reading the file: the worker only reads. A password
 * gives its own code; anything else (invalid structure, broken page tree, a parser that gives
 * up) means the file cannot be read as a PDF.
 */
function toExtractionError(errorName: string): DocumentExtractionError {
  return new DocumentExtractionError(errorName === 'PasswordException' ? 'ENCRYPTED' : 'NOT_A_PDF');
}

/**
 * The worker stopped without reporting. Over its memory limit: the file is to blame, the caller
 * gets the same code as for a reading that takes too long. Anything else (worker file not found,
 * crash) is a bug of ours: an error of its own, with no detail, so that it is not taken for a slow
 * PDF.
 */
function toStopError(error: Error & { code?: string }): Error {
  if (error.code === 'ERR_WORKER_OUT_OF_MEMORY') return new DocumentExtractionError('TIMEOUT');
  return new Error('The PDF reader stopped unexpectedly');
}

export class UnpdfDocumentExtractor implements DocumentExtractor {
  /**
   * The tests lower the limits; the application keeps those of ADR-0005. `maxHeapMb` never under
   * a few MB: below about 3 MB, V8 cannot even start the worker and stops the whole process.
   */
  constructor(private readonly limits: DocumentLimits = DOCUMENT_LIMITS) {}

  extract(bytes: Uint8Array): Promise<ExtractedDocument> {
    const limits = this.limits;

    return new Promise((resolve, reject) => {
      // Before any worker is started. Thrown here, it rejects the promise like every other error.
      checkPdfFile(bytes, limits);
      // A copy, handed over to the worker (transferred, not copied again): the caller keeps its own.
      const copy = new Uint8Array(bytes);
      const input: ReaderInput = { bytes: copy, maxTextLength: limits.maxTextLength };
      const reader = new Worker(READER_FILE, {
        workerData: input,
        transferList: [copy.buffer],
        resourceLimits: { maxOldGenerationSizeMb: limits.maxHeapMb },
        // No environment (so no secret) and no console: nothing of the file reaches the logs.
        env: {},
        stdout: true,
        stderr: true,
      });
      reader.stdout.resume();
      reader.stderr.resume();

      // A real timer: the API thread stays free while the worker reads, so it fires on time and
      // stops the worker even in the middle of a page.
      const timer = setTimeout(
        () => fail(new DocumentExtractionError('TIMEOUT')),
        limits.timeoutMs,
      );
      const pages: ExtractedPage[] = [];
      let pageCount = 0;
      let textLength = 0;
      let settled = false;

      // Every way out goes through here once: the timer is cleared and the worker always stopped.
      const finish = (outcome: () => void): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        void reader.terminate();
        outcome();
      };
      const fail = (error: Error): void => finish(() => reject(error));

      reader.on('message', (message: ReaderMessage) => {
        // `terminate()` takes a moment: messages already sent may still arrive, nobody needs them.
        if (settled) return;
        try {
          switch (message.kind) {
            case 'opened': {
              checkPageCount(message.pageCount, limits);
              checkCopyAllowed(message.copyAllowed);
              pageCount = message.pageCount;
              const readPages: ReaderCommand = 'read-pages';
              reader.postMessage(readPages);
              break;
            }
            case 'page':
              textLength += message.text.length;
              checkTextLength(textLength, limits);
              pages.push({ page: message.page, text: message.text });
              break;
            case 'done':
              checkHasText(pages.map(({ text }) => text));
              finish(() => resolve({ pageCount, pages }));
              break;
            case 'failed':
              fail(toExtractionError(message.errorName));
              break;
          }
        } catch (error) {
          // Only the domain checks throw here: their closed errors.
          fail(error instanceof DocumentExtractionError ? error : new Error('Unexpected error'));
        }
      });
      reader.on('error', (error: Error) => fail(toStopError(error)));
      // Gone without `done` nor `failed` (an error has already settled the promise otherwise).
      reader.on('exit', () => fail(new Error('The PDF reader stopped before the end')));
    });
  }
}
