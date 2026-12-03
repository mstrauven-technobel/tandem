// The VectorStore port: indexes course material sections and teaching method cards, and finds
// them by meaning.
// It speaks business (sections, trainings, competencies): no ChromaDB type crosses it, so the
// tests use the fake and a later store would only need a new adapter.
import type {
  CompetencyCode,
  Confidentiality,
  CourseMaterialSection,
  LowMediumHigh,
  TeachingMethod,
  TeachingMethodGoal,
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
  /**
   * Makes the index hold exactly these cards: the file is the whole catalogue, so a card removed
   * from it is removed from the index too. Cards are identified by their code.
   */
  replaceTeachingMethods(methods: readonly TeachingMethod[]): Promise<void>;
  /** The `limit` (a positive integer) closest cards to the request, best first. */
  searchTeachingMethods(
    query: string,
    filter: TeachingMethodFilter,
    limit: number,
  ): Promise<TeachingMethodSearchResult[]>;
}

/** Every criterion is optional: a card must match all those given (`suitedFor`, ADR-0004). */
export interface TeachingMethodFilter {
  goal?: TeachingMethodGoal;
  participation?: LowMediumHigh;
  heterogeneity?: LowMediumHigh;
  /** Number of learners: the card's `suitedFor.groupSize` range must include it. */
  groupSize?: number;
}

export interface TeachingMethodSearchResult {
  /** The whole card, read back after the search (ADR-0004). */
  method: TeachingMethod;
  /** Same meaning as `SectionSearchResult.score`. */
  score: number;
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

/** French wording of the goals: the codes alone carry no meaning for the model. */
const GOAL_LABELS: Record<TeachingMethodGoal, string> = {
  INTRODUCE_NOTION: 'introduire une notion',
  PRACTICE: 'faire pratiquer',
  REVIEW: 'réviser',
  ENGAGE_PASSIVE_GROUP: 'faire participer un groupe passif',
};

/** Text of a card turned into a vector (ADR-0004): its name, then its principle and goals. */
export const teachingMethodText = (method: TeachingMethod): string =>
  `${method.name}\n\n${method.principle}\n\nObjectifs : ${method.goals.map((goal) => GOAL_LABELS[goal]).join(', ')}`;
