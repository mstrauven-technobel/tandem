// Port (architecture.md): the search of the course materials. Since n° 20 the API reads them through
// the course-materials MCP server, like any other client (ADR-0002, revision of 2026-12-12); the
// fake keeps the tests off the network.
import type { FoundSection, TrainingCode } from '@tandem/schemas';

export interface MaterialSectionQuery {
  /** Checked by the request schemas: `NOTION_MIN_LENGTH` to `NOTION_MAX_LENGTH` characters. */
  notion: string;
  trainingCode: TrainingCode;
}

export interface CourseMaterialSearch {
  /**
   * The sections of the training closest to the notion, in the current version of their material
   * (CA7), at most `limit` (`MAX_SEARCH_RESULTS`). The content is raw: the caller frames it (LLM01).
   * Rejects with `CourseMaterialsUnavailableError` when the materials cannot be read.
   */
  searchSections(query: MaterialSectionQuery, limit: number): Promise<FoundSection[]>;
}

export const COURSE_MATERIAL_SEARCH = Symbol('CourseMaterialSearch');

/** The materials cannot be read now (server stopped, too slow, or failing): 503, a closed code. */
export class CourseMaterialsUnavailableError extends Error {
  override readonly name = 'CourseMaterialsUnavailableError';

  /** `cause` keeps what failed, for debugging; the trainer only gets the closed code. */
  constructor(options?: { cause?: unknown }) {
    super('The course materials cannot be read', options);
  }
}
