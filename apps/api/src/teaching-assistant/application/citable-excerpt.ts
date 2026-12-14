// How an excerpt is shown to the LLM, for every kind of generation: the citation line written by
// the code, then the excerpt framed as untrusted data (OWASP LLM01).
import type { GenerationSource } from '@tandem/schemas';
import { frameDocument } from '@tandem/untrusted-content';

interface MaterialExcerptIds {
  materialId: string;
  version: number;
  sectionId: string;
}

interface DocumentExcerptIds {
  documentId: string;
  page: number;
}

/** The source of a course material excerpt: a section of one version. */
export const materialSource = ({ materialId, version, sectionId }: MaterialExcerptIds) =>
  ({ kind: 'MATERIAL', materialId, version, sectionId }) satisfies GenerationSource;

/** The source of an imported document excerpt: one page. */
export const documentSource = ({ documentId, page }: DocumentExcerptIds) =>
  ({ kind: 'DOCUMENT', documentId, page }) satisfies GenerationSource;

/** Same form as the chunk id of the index (`chunkId`), so the source attribute passes `frameDocument`. */
export const materialChunkId = (excerpt: MaterialExcerptIds): string =>
  `${excerpt.materialId}:${excerpt.version}:${excerpt.sectionId}#0`;

/** One page of an imported document, as the source attribute of its frame. */
export const documentChunkId = (excerpt: DocumentExcerptIds): string =>
  `${excerpt.documentId}:p${excerpt.page}`;

/**
 * The citation is written by the code, OUTSIDE the frame: the LLM copies it as is, and the
 * validation compares it with `providedSources` (UNKNOWN_SOURCE).
 */
export function citable(source: GenerationSource, chunkId: string, content: string): string {
  return `Pour citer : ${JSON.stringify(source)}\n${frameDocument(chunkId, content)}`;
}
