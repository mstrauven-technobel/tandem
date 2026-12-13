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
