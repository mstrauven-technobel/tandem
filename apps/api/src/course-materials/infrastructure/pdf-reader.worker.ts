// Reads a PDF in a worker thread (ADR-0005, revision of 2026-12-06): PDF.js never gives the hand
// back while it reads a page, so it runs here, where the API can stop it at any time.
// The worker only reads and reports; the adapter decides (limits, closed errors).
// Node runs this file without compiling it: erasable types only, and no import but unpdf.
import { type MessagePort, parentPort, workerData } from 'node:worker_threads';
import { getResolvedPDFJS } from 'unpdf';

/** What the adapter gives the worker when it starts it. */
export interface ReaderInput {
  bytes: Uint8Array;
  maxTextLength: number;
}

/** The go-ahead of the adapter, once it has checked the page count and the rights. */
export type ReaderCommand = 'read-pages';

/** What the worker tells the adapter, in this order: opened, page…, done; or failed at any time. */
export type ReaderMessage =
  | { kind: 'opened'; pageCount: number; copyAllowed: boolean }
  | { kind: 'page'; page: number; text: string }
  | { kind: 'done' }
  /** The name of the PDF.js error only: its message may quote bytes of the file. */
  | { kind: 'failed'; errorName: string };

async function read(port: MessagePort, { bytes, maxTextLength }: ReaderInput): Promise<void> {
  const send = (message: ReaderMessage): void => port.postMessage(message);
  // Setting up, outside the `try`: a failure here is a bug of ours, not a problem of the file. It
  // stops the worker with an error, which the adapter reports as such (not as a closed code).
  const { getDocument, PermissionFlag, VerbosityLevel } = await getResolvedPDFJS();
  // ERRORS only: the warnings of PDF.js quote parts of the file, never logged.
  const loadingTask = getDocument({ data: bytes, verbosity: VerbosityLevel.ERRORS });
  try {
    const pdf = await loadingTask.promise;
    // `null`: not encrypted, so no restriction. Otherwise the set of rights the author granted.
    const permissions = await pdf.getPermissions();
    const copyAllowed = permissions === null || permissions.has(PermissionFlag.COPY);
    send({ kind: 'opened', pageCount: pdf.numPages, copyAllowed });
    await new Promise((resolve) => port.once('message', resolve));

    // Never more than the limit plus one character goes to the API: enough for the adapter to see
    // that the limit is passed, without a huge page crossing over to its memory.
    let remaining = maxTextLength + 1;
    for (let page = 1; page <= pdf.numPages; page++) {
      // The items, a line break at each end of line, as unpdf's `extractText` does. PDF.js already
      // leaves out a text placed outside the page.
      const { items } = await (await pdf.getPage(page)).getTextContent();
      const text = items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
        .join('')
        .slice(0, remaining);
      remaining -= text.length;
      send({ kind: 'page', page, text });
      if (remaining === 0) return;
    }
    send({ kind: 'done' });
  } catch (error) {
    send({ kind: 'failed', errorName: error instanceof Error ? error.name : 'unknown' });
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}

// Only when started as a worker: importing the file for its types runs nothing.
if (parentPort) void read(parentPort, workerData as ReaderInput);
