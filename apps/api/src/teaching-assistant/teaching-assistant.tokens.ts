// Injection tokens of the module. The VectorStore port lives in a package shared by several
// processes: each NestJS module that uses it declares its own token (architecture.md).
export const VECTOR_STORE = Symbol('TeachingAssistantVectorStore');
