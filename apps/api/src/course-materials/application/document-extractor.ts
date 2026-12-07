// Port DocumentExtractor (ADR-0005): the text of a PDF, page by page. A business interface, with no
// type of the library behind it: replacing unpdf by pdfjs-dist means a second adapter, nothing else.

export interface ExtractedPage {
  /** Counted from 1, as in the chunk id `{documentId}:p{page}#{n}`. */
  page: number;
  /** Raw text: untrusted, cleaned and checked afterwards (`@tandem/untrusted-content`). */
  text: string;
}

export interface ExtractedDocument {
  pageCount: number;
  pages: ExtractedPage[];
}

export interface DocumentExtractor {
  /**
   * Reads the file in memory, never on disk nor in the logs. The caller checks what needs no
   * library (ADR-0005): size and signature before (`checkPdfFile`), some text after
   * (`checkHasText`); the adapter checks what needs the reading (pages, rights, text, time).
   * @throws DocumentExtractionError with one of the closed codes of the domain.
   */
  extract(bytes: Uint8Array): Promise<ExtractedDocument>;
}

export const DOCUMENT_EXTRACTOR = Symbol('DocumentExtractor');
