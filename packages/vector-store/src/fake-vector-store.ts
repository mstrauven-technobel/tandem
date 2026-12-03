// In-memory VectorStore for the tests of the API, the indexer and the MCP server: no Docker, no
// model. It applies the same filters as ChromaDB but scores by shared words, not by meaning:
// enough to test the code around the search, not the quality of the search itself.
import type { TeachingMethod } from '@tandem/schemas';
import {
  chunkId,
  teachingMethodText,
  textToEmbed,
  type IndexedSection,
  type SectionSearchFilter,
  type SectionSearchResult,
  type TeachingMethodFilter,
  type TeachingMethodSearchResult,
  type VectorStore,
} from './vector-store.js';

const words = (text: string): Set<string> =>
  new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

/** Share of the query words found in the text. */
const sharedWordsScore = (query: string, text: string): number => {
  const queryWords = words(query);
  const textWords = words(text);
  const shared = [...queryWords].filter((word) => textWords.has(word)).length;
  return queryWords.size === 0 ? 0 : shared / queryWords.size;
};

const matchesFilter = (section: IndexedSection, filter: SectionSearchFilter): boolean =>
  section.trainingCode === filter.trainingCode &&
  (filter.module === undefined || section.module === filter.module) &&
  (filter.competencyCodes === undefined ||
    filter.competencyCodes.length === 0 ||
    filter.competencyCodes.some((code) => section.competencyCodes.includes(code)));

const matchesMethodFilter = (
  { goals, suitedFor }: TeachingMethod,
  filter: TeachingMethodFilter,
): boolean =>
  (filter.goal === undefined || goals.includes(filter.goal)) &&
  (filter.participation === undefined || suitedFor.participation.includes(filter.participation)) &&
  (filter.heterogeneity === undefined || suitedFor.heterogeneity.includes(filter.heterogeneity)) &&
  (filter.groupSize === undefined ||
    (suitedFor.groupSize.min <= filter.groupSize && filter.groupSize <= suitedFor.groupSize.max));

export class FakeVectorStore implements VectorStore {
  /** Keyed by chunk id, like ChromaDB: indexing a section again replaces it. */
  private readonly sections = new Map<string, IndexedSection>();
  /** Keyed by card code. */
  private readonly methods = new Map<string, TeachingMethod>();

  indexSections(sections: readonly IndexedSection[]): Promise<void> {
    // A copy, like ChromaDB: changing the caller's object afterwards changes nothing here.
    for (const section of sections) this.sections.set(chunkId(section), { ...section });
    return Promise.resolve();
  }

  searchSections(
    query: string,
    filter: SectionSearchFilter,
    limit: number,
  ): Promise<SectionSearchResult[]> {
    const results = [...this.sections.values()]
      .filter((section) => matchesFilter(section, filter))
      .map((section) => ({
        materialId: section.materialId,
        version: section.version,
        sectionId: section.sectionId,
        kind: section.kind,
        content: section.content,
        score: sharedWordsScore(query, textToEmbed(section)),
      }))
      .sort((a, b) => b.score - a.score);
    return Promise.resolve(results.slice(0, limit));
  }

  removeOtherVersions(materialId: string, keptVersion: number): Promise<void> {
    for (const [id, section] of this.sections) {
      if (section.materialId === materialId && section.version !== keptVersion) {
        this.sections.delete(id);
      }
    }
    return Promise.resolve();
  }

  replaceTeachingMethods(methods: readonly TeachingMethod[]): Promise<void> {
    this.methods.clear();
    // A deep copy: a card holds nested objects (steps, suitedFor).
    for (const method of methods) this.methods.set(method.code, structuredClone(method));
    return Promise.resolve();
  }

  searchTeachingMethods(
    query: string,
    filter: TeachingMethodFilter,
    limit: number,
  ): Promise<TeachingMethodSearchResult[]> {
    const results = [...this.methods.values()]
      .filter((method) => matchesMethodFilter(method, filter))
      .map((method) => ({
        method: structuredClone(method),
        score: sharedWordsScore(query, teachingMethodText(method)),
      }))
      .sort((a, b) => b.score - a.score);
    return Promise.resolve(results.slice(0, limit));
  }
}
