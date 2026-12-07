export {
  type IndexedReferenceChunk,
  type IndexedSection,
  type ReferenceChunkFilter,
  type ReferenceChunkSearchResult,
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
  REFERENCE_DOCUMENTS_COLLECTION,
  TEACHING_METHODS_COLLECTION,
  type ChromaVectorStoreOptions,
} from './chroma-vector-store.js';
export { FakeVectorStore } from './fake-vector-store.js';
export {
  referenceChunkId,
  referenceChunkText,
  teachingMethodText,
  textToEmbed,
} from './vector-store.js';
