// Adapter of the DocumentExtractor port, V1 (ADR-0005): unpdf, a serverless build of PDF.js.
import { getResolvedPDFJS } from 'unpdf';
import type { DocumentExtractor, ExtractedDocument } from '../application/document-extractor.js';
import {
  checkHasText,
  checkPageCount,
  checkPdfFile,
  DOCUMENT_LIMITS,
  DocumentExtractionError,
  type DocumentLimits,
} from '../domain/document-extraction.js';

type Pdfjs = Awaited<ReturnType<typeof getResolvedPDFJS>>;
type PdfDocument = Awaited<ReturnType<Pdfjs['getDocument']>['promise']>;

/**
 * The names PDF.js gives to the errors of a file it cannot read. PDF.js renames every error of its
 * parser (a FormatError, a broken page tree…) `UnknownErrorException` before handing it over.
 */
const UNREADABLE_PDF_ERRORS = new Set(['InvalidPDFException', 'UnknownErrorException']);

/** A file that cannot be read becomes a closed code: its message may quote bytes of the file. */
function toExtractionError(error: unknown): unknown {
  if (error instanceof DocumentExtractionError) return error;
  const name = error instanceof Error ? error.name : '';
  if (name === 'PasswordException') return new DocumentExtractionError('ENCRYPTED');
  if (UNREADABLE_PDF_ERRORS.has(name)) return new DocumentExtractionError('NOT_A_PDF');
  return error;
}

/**
 * The text of one page, built as unpdf's `extractText` does: the items, a line break at each end
 * of line. PDF.js already leaves out a text placed outside the page (tested), but other hidden
 * text (white on white, under an image) is read: PDF.js does not give the colour of a text.
 */
async function pageText(pdf: PdfDocument, page: number): Promise<string> {
  const { items } = await (await pdf.getPage(page)).getTextContent();
  return items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join('');
}

export class UnpdfDocumentExtractor implements DocumentExtractor {
  /** The tests lower the limits and drive the clock; the application keeps those of ADR-0005. */
  constructor(
    private readonly limits: DocumentLimits = DOCUMENT_LIMITS,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Time limit: checked after the opening and after each page. A timer could not do it: PDF.js
   * reads in this thread without ever giving the hand back to the timers (a 0 ms timer let 150
   * pages through). Limit: one page that takes very long is only stopped after it.
   */
  async extract(bytes: Uint8Array): Promise<ExtractedDocument> {
    checkPdfFile(bytes, this.limits);
    const deadline = this.now() + this.limits.timeoutMs;
    const checkTime = (): void => {
      if (this.now() >= deadline) throw new DocumentExtractionError('TIMEOUT');
    };

    const { getDocument, VerbosityLevel } = await getResolvedPDFJS();
    // A copy: PDF.js may take over the buffer it is given, the caller keeps its own.
    // ERRORS only: the warnings of PDF.js quote parts of the file, never logged (ADR-0005).
    // No `isEvalSupported` option: the bundled PDF.js no longer has the code that compiled fonts
    // into JavaScript (CVE-2024-4367), and it never runs the scripts of a PDF.
    const loadingTask = getDocument({
      data: new Uint8Array(bytes),
      verbosity: VerbosityLevel.ERRORS,
    });
    try {
      const pdf = await loadingTask.promise;
      checkPageCount(pdf.numPages, this.limits);
      checkTime();
      const pages = [];
      for (let page = 1; page <= pdf.numPages; page++) {
        pages.push({ page, text: await pageText(pdf, page) });
        checkTime();
      }
      checkHasText(pages.map(({ text }) => text));
      return { pageCount: pdf.numPages, pages };
    } catch (error) {
      throw toExtractionError(error);
    } finally {
      // The loading task, not the document: it exists even when the opening failed. A failure to
      // free must not hide the closed error being thrown.
      await loadingTask.destroy().catch(() => undefined);
    }
  }
}
