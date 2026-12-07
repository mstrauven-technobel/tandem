// Import of a reference document (ADR-0005): the trainer gives a PDF, Tandem checks it, extracts and
// cleans its text, cuts it into chunks, indexes them in ChromaDB, then records the document in
// `reference_documents`. Prisma is used directly, without a port (ADR-0007).
import { createHash, randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import { chunkReferenceDocument, REFERENCE_CHUNK_TOKEN_BUDGET } from '@tandem/indexer';
import type { Confidentiality, TrainingCode } from '@tandem/schemas';
import { findSuspiciousPhrases, removeInvisibleCharacters } from '@tandem/untrusted-content';
import { referenceChunkText, type VectorStore } from '@tandem/vector-store';
import { z } from 'zod';
import {
  checkHasText,
  checkPdfFile,
  DOCUMENT_LIMITS,
  type DocumentLimits,
  pagesWithoutText,
} from '../domain/document-extraction.js';
import type { DocumentExtractor, ExtractedPage } from './document-extractor.js';

export interface ReferenceDocumentImport {
  /** The file as received: never written to disk nor kept, only its text is. */
  file: Uint8Array;
  title: string;
  trainingCode: TrainingCode;
  /** An organization code, as for the course materials (V3 partitioning). */
  owner: string;
  confidentiality: Confidentiality;
}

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

/** The JSON column `flagged_pages`: page numbers, counted from 1. */
const PageNumbersSchema = z.array(z.int().positive());

/** SHA-256 of the bytes of the file, as received: the same file always gives the same value. */
export const fingerprintOf = (file: Uint8Array): string =>
  createHash('sha256').update(file).digest('hex');

/** The pages where a suspicious phrase was found, counted from 1. */
const pagesWithSuspiciousPhrases = (pages: readonly ExtractedPage[]): number[] =>
  pages.filter(({ text }) => findSuspiciousPhrases(text).length > 0).map(({ page }) => page);

export class ImportReferenceDocument {
  private readonly logger = new Logger(ImportReferenceDocument.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly extractor: DocumentExtractor,
    private readonly vectorStore: VectorStore,
    /** `LocalEmbedder.countPassageTokens`; the tests pass a simpler counter. */
    private readonly countPassageTokens: (text: string) => number,
    private readonly limits: DocumentLimits = DOCUMENT_LIMITS,
  ) {}

  async execute(request: ReferenceDocumentImport): Promise<ReferenceDocumentImportResult> {
    // Size and signature first: a file that is not a PDF never reaches the reader (ADR-0005).
    checkPdfFile(request.file, this.limits);

    const fingerprint = fingerprintOf(request.file);
    // Looked for in this training of this owner only (ADR-0005, revision of 2026-12-07): the same
    // file in another training is another document, and its existence is never told.
    const known = await this.prisma.referenceDocument.findUnique({
      where: {
        owner_trainingCode_fingerprint: {
          owner: request.owner,
          trainingCode: request.trainingCode,
          fingerprint,
        },
      },
    });
    if (known && known.deletedAt === null) {
      return {
        status: 'ALREADY_INDEXED',
        documentId: known.id,
        pageCount: known.pageCount,
        // A JSON column: read back through its schema.
        flaggedPages: PageNumbersSchema.parse(known.flaggedPages),
      };
    }

    const { pageCount, pages } = await this.extractor.extract(request.file);
    // Cleaned before any check: a page made only of invisible characters is a page without text.
    // The text counted, searched and indexed is the one that will reach a prompt.
    const cleaned = pages.map(({ page, text }) => ({
      page,
      text: removeInvisibleCharacters(text),
    }));
    checkHasText(cleaned.map(({ text }) => text));
    const pagesWithPhrases = pagesWithSuspiciousPhrases(cleaned);

    // Reimport of a withdrawn document: same id (its chunk ids and the generations that cite it
    // stay valid), its first title and confidentiality are kept. Its training and owner are those
    // of the request: the document was found by them.
    const documentId = known?.id ?? randomUUID();
    const document = known
      ? { ...request, title: known.title, confidentiality: known.confidentiality }
      : request;
    // The budget is counted on the text the model will read: the title, then the chunk.
    const countTokens = (text: string): number =>
      this.countPassageTokens(referenceChunkText({ documentTitle: document.title, content: text }));
    const chunks = chunkReferenceDocument(cleaned, {
      countTokens,
      budget: REFERENCE_CHUNK_TOKEN_BUDGET,
    }).map((chunk) => ({
      documentId,
      documentTitle: document.title,
      page: chunk.page,
      index: chunk.index,
      // The chunk is searched too: cutting a "word" longer than the budget can bring a phrase to
      // light that its page hid (letters glued in front of it).
      flagged:
        pagesWithPhrases.includes(chunk.page) || findSuspiciousPhrases(chunk.text).length > 0,
      trainingCode: document.trainingCode,
      owner: document.owner,
      confidentiality: document.confidentiality,
      content: chunk.text,
    }));
    // The trainer is shown every page with a flagged chunk, in order.
    const flaggedPages = [
      ...new Set(chunks.filter(({ flagged }) => flagged).map(({ page }) => page)),
    ];

    // Indexed first, recorded after: a recorded document always has its chunks, so a new attempt
    // never stops at ALREADY_INDEXED on a document that cannot be found. If anything fails, the
    // chunks already sent are removed: none stays under an id that no row knows.
    try {
      // Removed first: if the chunking changed since, no chunk of the former cut stays behind.
      await this.vectorStore.removeReferenceDocument(documentId);
      await this.vectorStore.indexReferenceChunks(chunks);
      if (known) {
        await this.prisma.referenceDocument.update({
          where: { id: known.id },
          data: { deletedAt: null, pageCount, flaggedPages },
        });
      } else {
        await this.prisma.referenceDocument.create({
          data: {
            id: documentId,
            title: request.title,
            trainingCode: request.trainingCode,
            fingerprint,
            pageCount,
            flaggedPages,
            owner: request.owner,
            confidentiality: request.confidentiality,
          },
        });
      }
    } catch (error) {
      // Best effort: the error that matters is the first one, rethrown whatever happens here. A
      // failure is logged (the id only, A09): chunks may be left under an id no row knows.
      await this.vectorStore.removeReferenceDocument(documentId).catch(() => {
        this.logger.error(`Chunks of reference document ${documentId} may be left in the index`);
      });
      throw error;
    }

    return {
      status: known ? 'REACTIVATED' : 'IMPORTED',
      documentId,
      pageCount,
      chunkCount: chunks.length,
      flaggedPages,
      pagesWithoutText: pagesWithoutText(cleaned),
    };
  }
}
