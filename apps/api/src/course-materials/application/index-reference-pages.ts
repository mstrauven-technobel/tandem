// Indexing of an imported document (ADR-0005, second revision of 2026-12-07): its pages cut into
// chunks, the chunks flagged, then embedded and sent to the index. The heavy part of an import: the
// application runs it in a worker of its own, the tests call it here, in the same thread. Not a port
// (no replacement planned): only where it runs changes.
import { chunkReferenceDocument, REFERENCE_CHUNK_TOKEN_BUDGET } from '@tandem/embeddings';
import type { Confidentiality, TrainingCode } from '@tandem/schemas';
import { findSuspiciousPhrases } from '@tandem/untrusted-content';
import { referenceChunkText, type VectorStore } from '@tandem/vector-store';
import { checkChunkCount, type DocumentLimits } from '../domain/document-extraction.js';
import type { ExtractedPage } from './document-extractor.js';

export interface ReferenceIndexing {
  documentId: string;
  title: string;
  trainingCode: TrainingCode;
  owner: string;
  confidentiality: Confidentiality;
  /** Cleaned of their invisible characters (`removeInvisibleCharacters`), as they will be read. */
  pages: readonly ExtractedPage[];
}

export interface ReferenceIndexingResult {
  chunkCount: number;
  /** Every page with a flagged chunk, in order. */
  flaggedPages: number[];
}

export type IndexReferencePages = (indexing: ReferenceIndexing) => Promise<ReferenceIndexingResult>;

export const INDEX_REFERENCE_PAGES = Symbol('IndexReferencePages');

export interface IndexingTools {
  vectorStore: VectorStore;
  /** `LocalEmbedder.countPassageTokens`; the tests pass a simpler counter. */
  countPassageTokens: (text: string) => number;
  limits: Pick<DocumentLimits, 'maxChunks'>;
}

/** The pages where a suspicious phrase was found, counted from 1. */
const pagesWithSuspiciousPhrases = (pages: readonly ExtractedPage[]): number[] =>
  pages.filter(({ text }) => findSuspiciousPhrases(text).length > 0).map(({ page }) => page);

export async function indexReferencePages(
  indexing: ReferenceIndexing,
  { vectorStore, countPassageTokens, limits }: IndexingTools,
): Promise<ReferenceIndexingResult> {
  const pagesWithPhrases = pagesWithSuspiciousPhrases(indexing.pages);
  // The budget is counted on the text the model will read: the title, then the chunk.
  const countTokens = (text: string): number =>
    countPassageTokens(referenceChunkText({ documentTitle: indexing.title, content: text }));
  const chunks = chunkReferenceDocument(indexing.pages, {
    countTokens,
    budget: REFERENCE_CHUNK_TOKEN_BUDGET,
  }).map((chunk) => ({
    documentId: indexing.documentId,
    documentTitle: indexing.title,
    page: chunk.page,
    index: chunk.index,
    // The chunk is searched too: cutting a "word" longer than the budget can bring a phrase to
    // light that its page hid (letters glued in front of it).
    flagged: pagesWithPhrases.includes(chunk.page) || findSuspiciousPhrases(chunk.text).length > 0,
    trainingCode: indexing.trainingCode,
    owner: indexing.owner,
    confidentiality: indexing.confidentiality,
    content: chunk.text,
  }));
  // Before the first embedding: the cost of an import follows its number of chunks.
  checkChunkCount(chunks.length, limits);

  // Removed first: if the chunking changed since a former indexing, no chunk of it stays behind.
  await vectorStore.removeReferenceDocument(indexing.documentId);
  await vectorStore.indexReferenceChunks(chunks);
  return {
    chunkCount: chunks.length,
    flaggedPages: [...new Set(chunks.filter(({ flagged }) => flagged).map(({ page }) => page))],
  };
}
