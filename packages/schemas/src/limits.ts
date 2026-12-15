// Limits shared by the API schemas and the web form, in a file without Zod: the front imports
// them (`@tandem/schemas/limits`) without bundling the whole Zod library.

/** Beyond half a day, it is a lesson plan rather than a method card (and a much larger answer). */
export const MAX_TEACHING_METHOD_DURATION_MIN = 240;

/** The notion names a subject, in a few words: never a learner. */
export const NOTION_MAX_LENGTH = 200;

/**
 * The search of the course materials needs two characters at least (`CourseMaterialSearchQuery`):
 * the notion is what it searches, so a shorter one is refused at the boundary (400), not later.
 */
export const SEARCH_QUERY_MIN_LENGTH = 2;
export const NOTION_MIN_LENGTH = SEARCH_QUERY_MIN_LENGTH;

/** The bearer token shared by the API and the MCP server (n° 20): both refuse a shorter one. */
export const MCP_SERVER_TOKEN_MIN_LENGTH = 32;

/** A plan covers 1 to 5 days: beyond, the answer would not fit in one call (OWASP LLM10, ADR-0012). */
export const MAX_PLAN_DAYS = 5;

/** A reference document's title (ADR-0005): it goes into the embedded text, with the chunks. */
export const REFERENCE_DOCUMENT_TITLE_MAX_LENGTH = 200;

/** An imported PDF (ADR-0005), checked before any reading: its size, then its page count. */
export const REFERENCE_DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
export const REFERENCE_DOCUMENT_MAX_PAGES = 200;

/** The generation quota counts over the last hour (ADR-0014). */
export const QUOTA_WINDOW_MS = 60 * 60 * 1000;
