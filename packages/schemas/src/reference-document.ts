// The imported reference documents (ADR-0005), as the trainer sees them (n° 23): the result of an
// import, the list of the active documents, and the generations that cite one before it is
// withdrawn. Answers of the API only, so no Zod schema.
import type { TrainingCode } from './common.js';
import type { Confidentiality } from './course-material.js';
import type { GenerationSummary } from './generation-history.js';

/**
 * What the trainer is shown. `flaggedPages`: a suspicious phrase was found there (a signal, the
 * import goes on). `pagesWithoutText`: an image, a scan or a diagram the extraction does not read.
 */
export type ReferenceDocumentImportResult =
  | {
      status: 'IMPORTED' | 'REACTIVATED';
      documentId: string;
      pageCount: number;
      chunkCount: number;
      flaggedPages: number[];
      pagesWithoutText: number[];
    }
  /** Same file, still active: nothing is read again, so the pages without text are not known. */
  | { status: 'ALREADY_INDEXED'; documentId: string; pageCount: number; flaggedPages: number[] };

/** A row of `GET /reference-documents`: an active document of a training the trainer teaches. */
export interface ReferenceDocumentSummary {
  documentId: string;
  title: string;
  trainingCode: TrainingCode;
  confidentiality: Confidentiality;
  pageCount: number;
  /** Pages where a suspicious phrase was found at the import, counted from 1. */
  flaggedPages: number[];
  /** ISO 8601. */
  createdAt: string;
}

/**
 * The answer of `GET /reference-documents/:documentId/citations`, shown before a withdrawal
 * (ADR-0005): the trainer's own generations in full, those of the other trainers as a number only.
 * A rejected generation was replaced: it is not counted.
 */
export interface ReferenceDocumentCitations {
  generations: GenerationSummary[];
  otherTrainerCount: number;
}
