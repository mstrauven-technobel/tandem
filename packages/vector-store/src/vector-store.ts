// The VectorStore port: indexes course material sections and finds them by meaning.
// It speaks business (sections, trainings, competencies): no ChromaDB type crosses it, so the
// tests use the fake and a later store would only need a new adapter.
import type {
  CompetencyCode,
  Confidentiality,
  CourseMaterialSection,
  TrainingCode,
} from '@tandem/schemas';

/** One section of one version of a course material: one indexed chunk (ADR-0004). */
export interface IndexedSection {
  materialId: string;
  materialTitle: string;
  version: number;
  sectionId: string;
  sectionTitle: string;
  kind: CourseMaterialSection['kind'];
  trainingCode: TrainingCode;
  module: string;
  competencyCodes: readonly CompetencyCode[];
  /** Stored now, filtered on in V3 (access by organization). */
  owner: string;
  confidentiality: Confidentiality;
  /** Markdown content, returned as is for display and prompts. */
  content: string;
}

export interface SectionSearchFilter {
  /** Always required: a search never mixes trainings (LLM08, filter set by the server). */
  trainingCode: TrainingCode;
  module?: string;
  /** Keeps the sections that cover at least one of these competencies (empty: no filter). */
  competencyCodes?: readonly CompetencyCode[];
}

export interface SectionSearchResult {
  materialId: string;
  version: number;
  sectionId: string;
  kind: CourseMaterialSection['kind'];
  content: string;
  /**
   * Higher is closer. Only meaningful to rank the results of one search: the model gives even
   * unrelated texts a high cosine similarity, and the fake scores by shared words.
   */
  score: number;
}

export interface VectorStore {
  /** Adds the sections, or replaces those already indexed under the same chunk id. */
  indexSections(sections: readonly IndexedSection[]): Promise<void>;
  /** The `limit` (a positive integer) closest sections to the question, best first. */
  searchSections(
    query: string,
    filter: SectionSearchFilter,
    limit: number,
  ): Promise<SectionSearchResult[]>;
  /** Removes the chunks of every version of the material but `keptVersion` (CA7). */
  removeOtherVersions(materialId: string, keptVersion: number): Promise<void>;
}

/** Chunk id (ADR-0004). Never parsed back: `sectionId` is stored apart, in the metadata. */
export const chunkId = (section: IndexedSection): string =>
  `${section.materialId}:${section.version}:${section.sectionId}#0`;

/**
 * Text turned into a vector (ADR-0004): the titles give the section its context. The embedder
 * adds the "passage: " prefix; only `content` is kept for display.
 */
export const textToEmbed = (section: IndexedSection): string =>
  `${section.materialTitle} — ${section.sectionTitle}\n\n${section.content}`;
