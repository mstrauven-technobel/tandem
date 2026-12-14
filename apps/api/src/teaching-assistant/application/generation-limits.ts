// Settings of the generations, tuned after the evaluations (ADR-0015): the ceilings of each call
// and how much context the LLM receives. Deployment settings live in config/app-config.ts, and a
// value decided in an ADR stays next to its rule.

/**
 * Ceiling of each call (OWASP LLM10). With adaptive thinking, the reasoning counts in it too: a
 * card of a few sections fits well below. Kept under the limit of a call without streaming.
 */
export const TEACHING_METHOD_MAX_TOKENS = 16_000;

/**
 * Ceiling of each call (OWASP LLM10), reasoning included. Same as the teaching method card: 5 days
 * of about ten short blocks fit well below, and it stays under the limit of a call without
 * streaming.
 */
export const LESSON_PLAN_MAX_TOKENS = 16_000;

/** How many excerpts and cards the LLM receives: enough to choose, little enough to stay focused. */
export const TEACHING_METHOD_CONTEXT_LIMITS = {
  sections: 6,
  documentChunks: 3,
  methods: 3,
} as const;
