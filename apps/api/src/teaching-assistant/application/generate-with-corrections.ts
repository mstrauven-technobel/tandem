// The evaluator-optimizer loop shared by every kind of generation (ADR-0006): the LLM proposes,
// the code validates, the LLM corrects with the violated rules, at most 3 times (OWASP LLM10).
// After the last correction the proposal is kept with its remaining errors: the trainer decides.
import type { RemainingError } from '@tandem/schemas';
import { frameDocument } from '@tandem/untrusted-content';
import type { GenerationViolation } from '../domain/generation-violation.js';
import type { LlmProvider, StructuredOutputRequest } from './llm-provider.js';
import { CORRECTION_HEADING, VIOLATIONS_HEADING } from './prompts/correction.prompt.js';

export const MAX_CORRECTIONS = 3;

export interface GenerationLoopResult<T> {
  proposal: T;
  /** `{ rule, location }` only: the message exists for the correction and is never kept (ADR-0006). */
  remainingErrors: RemainingError[];
  /** Number of corrections asked, from 0 to MAX_CORRECTIONS. */
  corrections: number;
}

/**
 * @throws LlmProviderError if a call fails (first proposal or a correction): the caller decides
 * what the trainer sees. Nothing is kept of a half-finished loop.
 */
export async function generateWithCorrections<T>(
  llm: LlmProvider,
  request: StructuredOutputRequest<T>,
  validate: (proposal: T) => GenerationViolation[],
): Promise<GenerationLoopResult<T>> {
  let proposal = await llm.generateObject(request);
  let violations = validate(proposal);
  let corrections = 0;

  while (violations.length > 0 && corrections < MAX_CORRECTIONS) {
    proposal = await llm.generateObject({
      ...request,
      input: correctionInput(request.input, proposal, violations),
    });
    corrections += 1;
    violations = validate(proposal);
  }

  return {
    proposal,
    remainingErrors: violations.map(({ rule, location }) => ({ rule, location })),
    corrections,
  };
}

/**
 * The port takes one message: the correction repeats the whole request (the excerpts are needed to
 * cite again), then the previous proposal and the violated rules. The proposal is framed like any
 * excerpt: it is LLM text, which may carry what an excerpt injected (OWASP LLM01).
 */
function correctionInput(
  originalInput: string,
  proposal: unknown,
  violations: readonly GenerationViolation[],
): string {
  return [
    originalInput,
    CORRECTION_HEADING,
    frameDocument('previous-proposal', JSON.stringify(proposal)),
    VIOLATIONS_HEADING,
    violations.map((violation) => `- ${violation.rule} : ${violation.message}`).join('\n'),
  ].join('\n\n');
}
