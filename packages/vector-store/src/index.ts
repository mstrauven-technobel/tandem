export {
  type IndexedSection,
  type SectionSearchFilter,
  type SectionSearchResult,
  type TeachingMethodFilter,
  type TeachingMethodSearchResult,
  type VectorStore,
} from './vector-store.js';
export {
  CHROMA_HOST,
  CHROMA_PORT,
  COURSE_MATERIALS_COLLECTION,
  createChromaVectorStore,
  TEACHING_METHODS_COLLECTION,
  type ChromaVectorStoreOptions,
} from './chroma-vector-store.js';
export { FakeVectorStore } from './fake-vector-store.js';
export { teachingMethodText, textToEmbed } from './vector-store.js';
