// Generation of a teaching method card (CA1, CA8, CA14) on the common loop: build the request from
// what the code gathered, ask the LLM, validate with the domain rules, correct at most 3 times.
// Gathering and saving are CreateTeachingMethod's: this use case only needs the LlmProvider port,
// so it is tested with the fake.
import {
  TeachingMethodProposalSchema,
  type GenerationSource,
  type TeachingMethodProposal,
} from '@tandem/schemas';
import { validateTeachingMethodProposal } from '../domain/teaching-method-proposal.js';
import {
  buildTeachingMethodPrompt,
  type TeachingMethodPromptInput,
} from './build-teaching-method-prompt.js';
import { generateWithCorrections, type GenerationLoopResult } from './generate-with-corrections.js';
import type { LlmProvider } from './llm-provider.js';

/**
 * Ceiling of each call (OWASP LLM10). With adaptive thinking, the reasoning counts in it too: a
 * card of a few sections fits well below. Kept under the limit of a call without streaming.
 */
export const TEACHING_METHOD_MAX_TOKENS = 16_000;

export interface TeachingMethodGeneration extends GenerationLoopResult<TeachingMethodProposal> {
  /** The sources given to the LLM, the very list the validation used: the saving keeps only these. */
  providedSources: readonly GenerationSource[];
}

export class GenerateTeachingMethod {
  constructor(private readonly llm: LlmProvider) {}

  /** @throws LlmProviderError if the LLM cannot give a proposal (refusal, cut answer, down). */
  async execute(input: TeachingMethodPromptInput): Promise<TeachingMethodGeneration> {
    const { instructions, input: message, constraints } = buildTeachingMethodPrompt(input);
    const result = await generateWithCorrections(
      this.llm,
      {
        instructions,
        input: message,
        schema: TeachingMethodProposalSchema,
        maxTokens: TEACHING_METHOD_MAX_TOKENS,
      },
      (proposal) => validateTeachingMethodProposal(proposal, constraints),
    );
    return { ...result, providedSources: constraints.providedSources };
  }
}
