// Injection tokens of the module. The VectorStore port lives in a package shared by several
// processes: each NestJS module that uses it declares its own token (architecture.md).
export const VECTOR_STORE = Symbol('CourseMaterialsVectorStore');

/** The local embedding model: not a port (no replacement planned), only loaded once. */
export const LOCAL_EMBEDDER = Symbol('LocalEmbedder');
