// Generation of a teaching method card (CA1, CA8, CA14) on the common loop: build the request from
// what the code gathered, ask the LLM, validate with the domain rules, correct at most 3 times.
// Gathering and saving are CreateTeachingMethod's: this use case only needs the LlmProvider port,
// so it is tested with the fake.
import {
  teachingMethodProposalSchemaFor,
  type GeneratedTeachingMethod,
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

export interface TeachingMethodGeneration extends GenerationLoopResult<GeneratedTeachingMethod> {
  /** The sources given to the LLM, the very list the validation used: the saving keeps only these. */
  providedSources: readonly GenerationSource[];
}

export class GenerateTeachingMethod {
  constructor(private readonly llm: LlmProvider) {}

  /** @throws LlmProviderError if the LLM cannot give a proposal (refusal, cut answer, down). */
  async execute(input: TeachingMethodPromptInput): Promise<TeachingMethodGeneration> {
    const { instructions, input: message, constraints } = buildTeachingMethodPrompt(input);
    // The LLM answers without the status of the solutions: the code sets it below (OWASP LLM09).
    const schema = teachingMethodProposalSchemaFor(input.exercises !== undefined);
    const result = await generateWithCorrections(
      this.llm,
      { instructions, input: message, schema, maxTokens: TEACHING_METHOD_MAX_TOKENS },
      (proposal) => validateTeachingMethodProposal(proposal, constraints),
    );
    return {
      ...result,
      proposal: withSolutionsToVerify(result.proposal),
      providedSources: constraints.providedSources,
    };
  }
}

/** A solution written by an LLM can be wrong: to verify until the trainer approves the card. */
function withSolutionsToVerify({
  exercises,
  ...card
}: TeachingMethodProposal): GeneratedTeachingMethod {
  return exercises === undefined
    ? card
    : {
        ...card,
        exercises: exercises.map((exercise) => ({ ...exercise, solutionStatus: 'TO_VERIFY' })),
      };
}
