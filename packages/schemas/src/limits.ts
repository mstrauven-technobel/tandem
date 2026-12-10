// Limits shared by the API schemas and the web form, in a file without Zod: the front imports
// them (`@tandem/schemas/limits`) without bundling the whole Zod library.

/** Beyond half a day, it is a lesson plan rather than a method card (and a much larger answer). */
export const MAX_TEACHING_METHOD_DURATION_MIN = 240;

/** The notion names a subject, in a few words: never a learner. */
export const NOTION_MAX_LENGTH = 200;

/** A plan covers 1 to 5 days: beyond, the answer would not fit in one call (OWASP LLM10, ADR-0012). */
export const MAX_PLAN_DAYS = 5;
