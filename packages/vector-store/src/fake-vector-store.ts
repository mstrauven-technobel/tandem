// In-memory VectorStore for the tests of the API, the indexer and the MCP server: no Docker, no
// model. It applies the same filters as ChromaDB but scores by shared words, not by meaning:
// enough to test the code around the search, not the quality of the search itself.
import {
  chunkId,
  textToEmbed,
  type IndexedSection,
  type SectionSearchFilter,
  type SectionSearchResult,
  type VectorStore,
} from './vector-store.js';

const words = (text: string): Set<string> =>
  new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

const matchesFilter = (section: IndexedSection, filter: SectionSearchFilter): boolean =>
  section.trainingCode === filter.trainingCode &&
  (filter.module === undefined || section.module === filter.module) &&
  (filter.competencyCodes === undefined ||
    filter.competencyCodes.length === 0 ||
    filter.competencyCodes.some((code) => section.competencyCodes.includes(code)));

export class FakeVectorStore implements VectorStore {
  /** Keyed by chunk id, like ChromaDB: indexing a section again replaces it. */
  private readonly sections = new Map<string, IndexedSection>();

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
    const queryWords = words(query);
    const results = [...this.sections.values()]
      .filter((section) => matchesFilter(section, filter))
      .map((section) => {
        const sectionWords = words(textToEmbed(section));
        const shared = [...queryWords].filter((word) => sectionWords.has(word)).length;
        return {
          materialId: section.materialId,
          version: section.version,
          sectionId: section.sectionId,
          kind: section.kind,
          content: section.content,
          score: queryWords.size === 0 ? 0 : shared / queryWords.size,
        };
      })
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
}
