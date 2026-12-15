// What the import of a PDF checks before and after the extraction of its text (ADR-0005), whatever
// the library behind the DocumentExtractor port. Pure: no I/O, no PDF library.

import { REFERENCE_DOCUMENT_MAX_BYTES, REFERENCE_DOCUMENT_MAX_PAGES } from '@tandem/schemas';

/** Closed list (ADR-0005): the interface turns each code into a message for the trainer. */
export const DOCUMENT_EXTRACTION_ERROR_CODES = [
  'NOT_A_PDF',
  'FILE_TOO_LARGE',
  'TOO_MANY_PAGES',
  'TOO_MUCH_TEXT',
  'ENCRYPTED',
  'COPY_NOT_ALLOWED',
  'NO_TEXT',
  'TIMEOUT',
] as const;
export type DocumentExtractionErrorCode = (typeof DOCUMENT_EXTRACTION_ERROR_CODES)[number];

/** The message is the code: never a detail of the library nor a part of the file. */
export class DocumentExtractionError extends Error {
  constructor(readonly code: DocumentExtractionErrorCode) {
    super(code);
    this.name = 'DocumentExtractionError';
  }
}

export interface DocumentLimits {
  maxBytes: number;
  maxPages: number;
  /** Characters of the whole document: what the indexing will cut, embed and store. */
  maxTextLength: number;
  /** For the whole reading: starting the reader, opening the file and extracting every page. */
  timeoutMs: number;
  /** Memory of the reader: its JavaScript heap; binary buffers are bounded by the time only. */
  maxHeapMb: number;
  /** Chunks of a document: each one is embedded, so they make the cost of an import. */
  maxChunks: number;
  /** For the whole indexing: starting its worker, loading the model, cutting, embedding, storing. */
  indexingTimeoutMs: number;
}

/** ADR-0005, revisions of 2026-12-06 and of 2026-12-07 (second one: `maxChunks`, `indexingTimeoutMs`). */
export const DOCUMENT_LIMITS: DocumentLimits = {
  // Shown to the trainer too: the front reads the same values.
  maxBytes: REFERENCE_DOCUMENT_MAX_BYTES,
  maxPages: REFERENCE_DOCUMENT_MAX_PAGES,
  maxTextLength: 1_000_000,
  timeoutMs: 10_000,
  maxHeapMb: 64,
  // About 70 s of embeddings on the development machine (measured on 2026-12-07).
  maxChunks: 1_000,
  // Covers the 1 000 chunks with room for a slower machine (to check on the demonstration one).
  indexingTimeoutMs: 120_000,
};

/** `%PDF-`, as bytes: compared one by one, no text decoding. */
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d];

/**
 * Checked before the library reads anything: the extension or the announced type prove nothing,
 * the first bytes do. Strict on purpose: a file with bytes before its signature is refused.
 */
export function checkPdfFile(bytes: Uint8Array, { maxBytes }: DocumentLimits): void {
  if (bytes.length > maxBytes) throw new DocumentExtractionError('FILE_TOO_LARGE');
  const isPdf = PDF_SIGNATURE.every((byte, index) => bytes[index] === byte);
  if (!isPdf) throw new DocumentExtractionError('NOT_A_PDF');
}

/** Read from the page tree, before any page is extracted: a 1000-page file is never processed. */
export function checkPageCount(pageCount: number, { maxPages }: DocumentLimits): void {
  if (pageCount > maxPages) throw new DocumentExtractionError('TOO_MANY_PAGES');
}

/**
 * The author of the PDF forbids copying its content: Tandem respects it, even if PDF.js could read
 * the text. Copying "for accessibility" is not enough: a capsule rewrites the content.
 */
export function checkCopyAllowed(copyAllowed: boolean): void {
  if (!copyAllowed) throw new DocumentExtractionError('COPY_NOT_ALLOWED');
}

/** The running total of the characters read so far, checked as the pages come. */
export function checkTextLength(textLength: number, { maxTextLength }: DocumentLimits): void {
  if (textLength > maxTextLength) throw new DocumentExtractionError('TOO_MUCH_TEXT');
}

/**
 * Checked once the text is cut, before the first embedding: a document too dense for its number of
 * characters (thousands of one-letter lines) is refused at once, not after minutes of work.
 */
export function checkChunkCount(
  chunkCount: number,
  { maxChunks }: Pick<DocumentLimits, 'maxChunks'>,
): void {
  if (chunkCount > maxChunks) throw new DocumentExtractionError('TOO_MUCH_TEXT');
}

/**
 * A scanned PDF (images without a text layer) gives no text: refused with a clear code, OCR is out
 * of scope. Some empty pages are fine (a cover, a blank page), not all of them.
 */
export function checkHasText(pageTexts: readonly string[]): void {
  if (pageTexts.every((text) => text.trim() === '')) throw new DocumentExtractionError('NO_TEXT');
}

/**
 * The pages (from 1) whose text is empty: an image, a scan or a diagram that the extraction does
 * not read. The import keeps the document but tells the trainer which pages were left out.
 */
export function pagesWithoutText(pages: readonly { page: number; text: string }[]): number[] {
  return pages.filter(({ text }) => text.trim() === '').map(({ page }) => page);
}
