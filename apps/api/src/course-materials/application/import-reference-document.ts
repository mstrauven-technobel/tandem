// Import of a reference document (ADR-0005): the trainer gives a PDF, Tandem checks it, extracts and
// cleans its text, has it indexed (`IndexReferencePages`: chunks in ChromaDB), then records the
// document in `reference_documents`. Prisma is used directly, without a port (ADR-0007).
import { createHash, randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@tandem/db';
import type { Confidentiality, ReferenceDocumentImportResult, TrainingCode } from '@tandem/schemas';
import { removeInvisibleCharacters } from '@tandem/untrusted-content';
import type { VectorStore } from '@tandem/vector-store';
import { z } from 'zod';
import {
  checkHasText,
  checkPdfFile,
  DOCUMENT_LIMITS,
  type DocumentLimits,
  pagesWithoutText,
} from '../domain/document-extraction.js';
import type { DocumentExtractor, ExtractedPage } from './document-extractor.js';
import type { IndexReferencePages, ReferenceIndexingResult } from './index-reference-pages.js';

export interface ReferenceDocumentImport {
  /** The file as received: never written to disk nor kept, only its text is. */
  file: Uint8Array;
  title: string;
  trainingCode: TrainingCode;
  /** An organization code, as for the course materials (V3 partitioning). */
  owner: string;
  confidentiality: Confidentiality;
}

type KnownDocument = Prisma.ReferenceDocumentModel;

/** The JSON column `flagged_pages`: page numbers, counted from 1. */
const PageNumbersSchema = z.array(z.int().positive());

/**
 * How long the removal of the chunks of a failed import is awaited: ChromaDB may accept the
 * connection and never answer, and the import lock is held until the use case ends.
 */
const COMPENSATION_WAIT_MS = 10_000;

/** SHA-256 of the bytes of the file, as received: the same file always gives the same value. */
export const fingerprintOf = (file: Uint8Array): string =>
  createHash('sha256').update(file).digest('hex');

export class ImportReferenceDocument {
  private readonly logger = new Logger(ImportReferenceDocument.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly extractor: DocumentExtractor,
    /** Only to remove the chunks of a failed import: the indexing itself goes through `indexPages`. */
    private readonly vectorStore: VectorStore,
    private readonly indexPages: IndexReferencePages,
    private readonly limits: DocumentLimits = DOCUMENT_LIMITS,
    /** The tests lower it; the application keeps `COMPENSATION_WAIT_MS`. */
    private readonly compensationWaitMs = COMPENSATION_WAIT_MS,
  ) {}

  async execute(request: ReferenceDocumentImport): Promise<ReferenceDocumentImportResult> {
    // Size and signature first: a file that is not a PDF never reaches the reader (ADR-0005).
    checkPdfFile(request.file, this.limits);

    const fingerprint = fingerprintOf(request.file);
    const known = await this.getKnownDocument(request, fingerprint);
    if (known && known.deletedAt === null) return alreadyIndexed(known);

    const { pageCount, pages } = await this.extractor.extract(request.file);
    const cleaned = cleanPages(pages);
    checkHasText(cleaned.map(({ text }) => text));

    const indexed = await this.indexThenRecord(request, known, fingerprint, pageCount, cleaned);
    return {
      status: known ? 'REACTIVATED' : 'IMPORTED',
      documentId: indexed.documentId,
      pageCount,
      chunkCount: indexed.chunkCount,
      flaggedPages: indexed.flaggedPages,
      pagesWithoutText: pagesWithoutText(cleaned),
    };
  }

  /**
   * Looked for in this training of this owner only (ADR-0005, revision of 2026-12-07): the same
   * file in another training is another document, and its existence is never told.
   */
  private getKnownDocument(
    request: ReferenceDocumentImport,
    fingerprint: string,
  ): Promise<KnownDocument | null> {
    return this.prisma.referenceDocument.findUnique({
      where: {
        owner_trainingCode_fingerprint: {
          owner: request.owner,
          trainingCode: request.trainingCode,
          fingerprint,
        },
      },
    });
  }

  /**
   * Indexed first, recorded after: a recorded document always has its chunks, so a new attempt
   * never stops at ALREADY_INDEXED on a document that cannot be found. If anything fails, the
   * chunks already sent are removed: none stays under an id that no row knows.
   */
  private async indexThenRecord(
    request: ReferenceDocumentImport,
    known: KnownDocument | null,
    fingerprint: string,
    pageCount: number,
    pages: ExtractedPage[],
  ): Promise<ReferenceIndexingResult & { documentId: string }> {
    // Reimport of a withdrawn document: same id (its chunk ids and the generations that cite it
    // stay valid), its first title and confidentiality are kept. Its training and owner are those
    // of the request: the document was found by them.
    const documentId = known?.id ?? randomUUID();
    try {
      const indexed = await this.indexPages({
        documentId,
        title: known?.title ?? request.title,
        trainingCode: request.trainingCode,
        owner: request.owner,
        confidentiality: known?.confidentiality ?? request.confidentiality,
        pages,
      });
      await this.record(request, known, { documentId, fingerprint, pageCount }, indexed);
      return { ...indexed, documentId };
    } catch (error) {
      // Best effort: the error that matters is the first one, rethrown whatever happens here.
      await this.removeChunks(documentId);
      throw error;
    }
  }

  /** A reimport reactivates the known row; a new document gets its row. */
  private async record(
    request: ReferenceDocumentImport,
    known: KnownDocument | null,
    {
      documentId,
      fingerprint,
      pageCount,
    }: { documentId: string; fingerprint: string; pageCount: number },
    { flaggedPages }: ReferenceIndexingResult,
  ): Promise<void> {
    if (known) {
      await this.prisma.referenceDocument.update({
        where: { id: known.id },
        data: { deletedAt: null, pageCount, flaggedPages },
      });
      return;
    }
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

  /**
   * Removes the chunks of a failed import, waiting `compensationWaitMs` at most. A failure, or no
   * answer in time, is logged (the id only, A09): chunks may be left under an id no row knows.
   */
  private async removeChunks(documentId: string): Promise<void> {
    let giveUp: NodeJS.Timeout | undefined;
    const removed = await Promise.race([
      this.vectorStore.removeReferenceDocument(documentId).then(
        () => true,
        () => false,
      ),
      new Promise<false>(
        (done) => (giveUp = setTimeout(() => done(false), this.compensationWaitMs)),
      ),
    ]);
    clearTimeout(giveUp);
    if (!removed) {
      this.logger.error(`Chunks of reference document ${documentId} may be left in the index`);
    }
  }
}

function alreadyIndexed(known: KnownDocument): ReferenceDocumentImportResult {
  return {
    status: 'ALREADY_INDEXED',
    documentId: known.id,
    pageCount: known.pageCount,
    // A JSON column: read back through its schema.
    flaggedPages: PageNumbersSchema.parse(known.flaggedPages),
  };
}

/**
 * Cleaned before any check: a page made only of invisible characters is a page without text. The
 * text counted, searched and indexed is the one that will reach a prompt.
 */
function cleanPages(pages: readonly ExtractedPage[]): ExtractedPage[] {
  return pages.map(({ page, text }) => ({ page, text: removeInvisibleCharacters(text) }));
}
