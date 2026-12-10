// Generation of a lesson plan (CA2, ADR-0012) on the common loop: build the request from what the
// code gathered, ask the LLM, validate with the domain rules, correct at most 3 times. Gathering
// and saving are CreateLessonPlan's (n° 15c): this use case only needs the LlmProvider port, so it
// is tested with the fake.
import {
  LessonPlanProposalSchema,
  type GenerationSource,
  type LessonPlanProposal,
} from '@tandem/schemas';
import { validateLessonPlan } from '../domain/lesson-plan.js';
import { buildLessonPlanPrompt, type LessonPlanPromptInput } from './build-lesson-plan-prompt.js';
import { generateWithCorrections, type GenerationLoopResult } from './generate-with-corrections.js';
import type { LlmProvider } from './llm-provider.js';

/**
 * Ceiling of each call (OWASP LLM10), reasoning included. Same as the teaching method card: 5 days
 * of about ten short blocks fit well below, and it stays under the limit of a call without
 * streaming.
 */
export const LESSON_PLAN_MAX_TOKENS = 16_000;

export interface LessonPlanGeneration extends GenerationLoopResult<LessonPlanProposal> {
  /** The sources given to the LLM, the very list the validation used: the saving keeps only these. */
  providedSources: readonly GenerationSource[];
}

export class GenerateLessonPlan {
  constructor(private readonly llm: LlmProvider) {}

  /** @throws LlmProviderError if the LLM cannot give a proposal (refusal, cut answer, down). */
  async execute(input: LessonPlanPromptInput): Promise<LessonPlanGeneration> {
    const { instructions, input: message, providedSources } = buildLessonPlanPrompt(input);
    const result = await generateWithCorrections(
      this.llm,
      {
        instructions,
        input: message,
        schema: LessonPlanProposalSchema,
        maxTokens: LESSON_PLAN_MAX_TOKENS,
      },
      (proposal) => validateLessonPlan(proposal, input.settings, providedSources),
    );
    return { ...result, providedSources };
  }
}
