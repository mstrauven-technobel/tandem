// How an excerpt is shown to the LLM, for every kind of generation: the citation line written by
// the code, then the excerpt framed as untrusted data (OWASP LLM01).
import type { GenerationSource } from '@tandem/schemas';
import { frameDocument } from '@tandem/untrusted-content';

/** A course material section found by the search (`SectionSearchResult`, without its score). */
export interface MaterialExcerpt {
  materialId: string;
  version: number;
  sectionId: string;
  content: string;
}

/** Same form as the chunk id of the index (`chunkId`), so the source attribute passes `frameDocument`. */
export const materialChunkId = (excerpt: {
  materialId: string;
  version: number;
  sectionId: string;
}): string => `${excerpt.materialId}:${excerpt.version}:${excerpt.sectionId}#0`;

/**
 * The citation is written by the code, OUTSIDE the frame: the LLM copies it as is, and the
 * validation compares it with `providedSources` (UNKNOWN_SOURCE).
 */
export function citable(source: GenerationSource, chunkId: string, content: string): string {
  return `Pour citer : ${JSON.stringify(source)}\n${frameDocument(chunkId, content)}`;
}
