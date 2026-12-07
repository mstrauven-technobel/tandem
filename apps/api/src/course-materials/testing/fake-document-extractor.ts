// Fake of the DocumentExtractor port, for the use cases (ImportReferenceDocument): returns the document
// or the error it was given, without reading any PDF. No contract test shared with the adapter
// (testing.md): the fake reads nothing, its result is chosen by the test, so there is no behaviour
// in common to check; the adapter has its own tests on real PDFs.
import type { DocumentExtractor, ExtractedDocument } from '../application/document-extractor.js';
import {
  DocumentExtractionError,
  type DocumentExtractionErrorCode,
} from '../domain/document-extraction.js';

export class FakeDocumentExtractor implements DocumentExtractor {
  /** The bytes of every call, to check that the caller sent the file as received. */
  readonly calls: Uint8Array[] = [];

  constructor(private readonly result: ExtractedDocument | DocumentExtractionErrorCode) {}

  /** A document with one page per text. */
  static withPages(...texts: string[]): FakeDocumentExtractor {
    return new FakeDocumentExtractor({
      pageCount: texts.length,
      pages: texts.map((text, index) => ({ page: index + 1, text })),
    });
  }

  extract(bytes: Uint8Array): Promise<ExtractedDocument> {
    this.calls.push(bytes);
    if (typeof this.result === 'string') {
      return Promise.reject(new DocumentExtractionError(this.result));
    }
    return Promise.resolve(structuredClone(this.result));
  }
}
