export {
  type IndexedSection,
  type SectionSearchFilter,
  type SectionSearchResult,
  type VectorStore,
} from './vector-store.js';
export {
  CHROMA_HOST,
  CHROMA_PORT,
  COURSE_MATERIALS_COLLECTION,
  createChromaVectorStore,
  type ChromaVectorStoreOptions,
} from './chroma-vector-store.js';
export { FakeVectorStore } from './fake-vector-store.js';
