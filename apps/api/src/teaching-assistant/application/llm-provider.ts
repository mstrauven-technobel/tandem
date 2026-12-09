// Port LlmProvider (ADR-0001): what the use cases ask of a LLM, in business terms. No type of the
// SDK behind it: the provider of the V3 may not be Anthropic, and the tests use a fake.
import type { z } from 'zod';

export interface StructuredOutputRequest<T> {
  /**
   * The system prompt: our instructions only, no secret (OWASP LLM07) and no untrusted text
   * (OWASP LLM01): course materials and documents go in `input`, framed by `frameDocument`.
   */
  instructions: string;
  /** The user message: the request, with the untrusted excerpts framed by `<document>`. */
  input: string;
  /** The shape of the answer: sent to the LLM to constrain it, then checked on what comes back. */
  schema: z.ZodType<T>;
  /** Ceiling on the answer, on every call (OWASP LLM10). */
  maxTokens: number;
}

export interface LlmProvider {
  /**
   * Asks for one object that matches `schema`. The result is always checked with Zod by the
   * adapter, even when the provider constrains its output (OWASP LLM05).
   * @throws LlmProviderError with one of the closed codes below.
   */
  generateObject<T>(request: StructuredOutputRequest<T>): Promise<T>;
}

export const LLM_PROVIDER = Symbol('LlmProvider');

/**
 * Why no object came back. Closed, so that a use case can decide without reading a message:
 * - `REFUSED`: the LLM declined (safety);
 * - `TRUNCATED`: `maxTokens` was reached before the end of the answer;
 * - `INVALID_OUTPUT`: the answer is not JSON or does not match the schema;
 * - `UNAVAILABLE`: the provider could not be reached or answered with an error (network, quota, key).
 */
export type LlmProviderErrorCode = 'REFUSED' | 'TRUNCATED' | 'INVALID_OUTPUT' | 'UNAVAILABLE';

export class LlmProviderError extends Error {
  override readonly name = 'LlmProviderError';

  /** `cause` is kept for the logs of the API: never the prompt nor the answer (llm.md). */
  constructor(
    readonly code: LlmProviderErrorCode,
    options?: { cause?: unknown },
  ) {
    super(`LLM call failed: ${code}`, options);
  }
}
