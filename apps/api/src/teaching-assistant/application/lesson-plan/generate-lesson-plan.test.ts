// Criterion of n° 15: an invalid plan is corrected; the remaining errors are kept for the trainer.
import type { GenerationSource, LessonPlanProposal } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { FakeLlmProvider } from '../../testing/fake-llm-provider.js';
import type { LessonPlanPromptInput } from './build-lesson-plan-prompt.js';
import { GenerateLessonPlan } from './generate-lesson-plan.js';
import { LESSON_PLAN_MAX_TOKENS } from '../generation-limits.js';

const givenSource: GenerationSource = {
  kind: 'MATERIAL',
  materialId: 'dev-loops',
  version: 2,
  sectionId: 'concept-while-loop',
};

const input: LessonPlanPromptInput = {
  notion: 'La boucle while',
  settings: {
    dayCount: 1,
    theoryDurationMin: 45,
    dayLengthMin: 420,
    maxTheoryBlockMin: 45,
    breakEveryMin: 90,
    imposedActivities: [],
  },
  group: null,
  materialExcerpts: [
    {
      materialId: 'dev-loops',
      version: 2,
      sectionId: 'concept-while-loop',
      content: 'La boucle while répète son bloc tant que la condition est vraie.',
    },
  ],
};

const planWithSources = (sources: GenerationSource[]): LessonPlanProposal => ({
  storyline: {
    context: 'Les apprenants programment le distributeur de billets d’une banque.',
    hooks: [{ day: 1, sequence: 1, text: 'Le distributeur rend la monnaie.' }],
  },
  days: [
    {
      day: 1,
      blocks: [
        {
          kind: 'THEORY',
          title: 'La boucle while',
          durationMin: 45,
          notions: ['boucle while'],
          sources,
        },
        { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
        { kind: 'BREAK', title: 'Pause', durationMin: 15 },
        { kind: 'RECAP', title: 'Récap', durationMin: 15, notions: ['boucle while'] },
      ],
    },
  ],
});

const valid = planWithSources([givenSource]);
const withInventedSource = planWithSources([{ ...givenSource, sectionId: 'invented-section' }]);
/** Two days for a plan of one: DAY_COUNT, plus a day without hook (STORYLINE_MISSING). */
const twoDays: LessonPlanProposal = {
  ...valid,
  days: [...valid.days, { ...valid.days[0]!, day: 2 }],
};

describe('GenerateLessonPlan', () => {
  it('returns a valid plan from one call, with the sources it was given', async () => {
    const llm = new FakeLlmProvider(valid);

    const result = await new GenerateLessonPlan(llm).execute(input);

    expect(result).toMatchObject({
      proposal: valid,
      remainingErrors: [],
      corrections: 0,
      providedSources: [givenSource],
    });
    expect(llm.requests[0]).toMatchObject({ maxTokens: LESSON_PLAN_MAX_TOKENS });
  });

  it('corrects an invented source: the LLM is told where, and its corrected plan is kept', async () => {
    const llm = new FakeLlmProvider(withInventedSource, valid);

    const result = await new GenerateLessonPlan(llm).execute(input);

    expect(result).toMatchObject({ proposal: valid, remainingErrors: [], corrections: 1 });
    expect(llm.requests[1]!.input).toContain(
      '- UNKNOWN_SOURCE : Source 1 of block 1 of day 1 is not one of the excerpts',
    );
  });

  it('corrects a plan with the wrong number of days', async () => {
    const llm = new FakeLlmProvider(twoDays, valid);

    const result = await new GenerateLessonPlan(llm).execute(input);

    expect(result.corrections).toBe(1);
    expect(llm.requests[1]!.input).toContain(
      '- DAY_COUNT : The plan has 2 day(s), expected exactly 1.',
    );
  });

  it('keeps the remaining errors, without their message, when the LLM never fixes them', async () => {
    const llm = new FakeLlmProvider(twoDays, twoDays, twoDays, twoDays);

    const result = await new GenerateLessonPlan(llm).execute(input);

    expect(result.corrections).toBe(3);
    expect(result.remainingErrors).toEqual(
      expect.arrayContaining([
        { rule: 'DAY_COUNT', location: {} },
        { rule: 'THEORY_TOTAL', location: {} },
      ]),
    );
  });
});
