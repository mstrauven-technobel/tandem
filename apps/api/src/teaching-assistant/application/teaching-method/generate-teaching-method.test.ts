// Criterion of n° 13: a valid card with its matter and its sources; an invented source is corrected.
import type { TeachingMethod, TeachingMethodProposal } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { FakeLlmProvider } from '../../testing/fake-llm-provider.js';
import type { TeachingMethodPromptInput } from './build-teaching-method-prompt.js';
import { GenerateTeachingMethod } from './generate-teaching-method.js';
import { TEACHING_METHOD_MAX_TOKENS } from '../generation-limits.js';

const rolePlay: TeachingMethod = {
  code: 'ROLE_PLAY',
  name: 'Jeu de rôle',
  principle: 'Les apprenants jouent une situation.',
  goals: ['INTRODUCE_NOTION'],
  suitedFor: { participation: ['LOW'], groupSize: { min: 5, max: 15 }, heterogeneity: ['LOW'] },
  steps: [{ description: 'Mise en situation', durationMin: 10 }],
  typicalDurationMin: { min: 20, max: 40 },
  materials: [],
  variants: [],
  guidedVersion: { steps: [{ description: 'Mise en situation', durationMin: 10 }], pitfalls: [] },
  source: { reference: 'Référence' },
};

const input: TeachingMethodPromptInput = {
  notion: 'La boucle while',
  durationMin: 30,
  trainer: {
    trainings: ['DEV'],
    planPreferences: { dayLengthMin: 420, maxTheoryBlockMin: 45, breakEveryMin: 90 },
    methodComfort: [],
    excludedMethods: [],
  },
  group: null,
  prerequisiteGaps: [],
  methods: [rolePlay],
  withExercises: false,
  materialExcerpts: [
    {
      materialId: 'dev-loops',
      version: 2,
      sectionId: 'concept-while-loop',
      content: 'La boucle while répète son bloc tant que la condition est vraie.',
    },
  ],
  documentExcerpts: [],
};

const givenSource = {
  kind: 'MATERIAL' as const,
  materialId: 'dev-loops',
  version: 2,
  sectionId: 'concept-while-loop',
};

const valid: TeachingMethodProposal = {
  methodCode: 'ROLE_PLAY',
  title: 'La boucle while en jeu de rôle',
  justification: {
    text: 'Un groupe peu participatif entre par le concret.',
    sources: [givenSource],
  },
  steps: [
    { title: 'Mise en situation', durationMin: 10, instructions: 'Présenter le distributeur.' },
    { title: 'Jeu de rôle', durationMin: 20, instructions: 'Un apprenant joue la condition.' },
  ],
  materials: ['Tableau blanc'],
  variant: 'En binômes.',
  content: [{ title: 'La boucle while', text: 'Elle répète son bloc.', sources: [givenSource] }],
};

const withInventedSource: TeachingMethodProposal = {
  ...valid,
  content: [
    {
      ...valid.content[0]!,
      sources: [{ kind: 'DOCUMENT', documentId: 'invented-doc', page: 12 }],
    },
  ],
};

describe('GenerateTeachingMethod', () => {
  it('returns a valid card with its matter and its sources, from one call', async () => {
    const llm = new FakeLlmProvider(valid);

    const result = await new GenerateTeachingMethod(llm).execute(input);

    expect(result).toMatchObject({ proposal: valid, remainingErrors: [], corrections: 0 });
    expect(llm.requests[0]).toMatchObject({ maxTokens: TEACHING_METHOD_MAX_TOKENS });
  });

  it('corrects an invented source: the LLM is told it, and its corrected card is kept', async () => {
    const llm = new FakeLlmProvider(withInventedSource, valid);

    const result = await new GenerateTeachingMethod(llm).execute(input);

    expect(result).toMatchObject({ proposal: valid, remainingErrors: [], corrections: 1 });
    expect(llm.requests[1]!.input).toContain(
      '- UNKNOWN_SOURCE : Source 1 of section 1 is not one of the excerpts',
    );
    // Its position, never the ids the LLM wrote: the message goes back outside the frame (LLM01).
    expect(llm.requests[1]!.input).not.toContain('- UNKNOWN_SOURCE : Source document');
  });

  it('keeps an invented source as a remaining error when the LLM never fixes it', async () => {
    const llm = new FakeLlmProvider(
      withInventedSource,
      withInventedSource,
      withInventedSource,
      withInventedSource,
    );

    const result = await new GenerateTeachingMethod(llm).execute(input);

    expect(result.remainingErrors).toEqual([{ rule: 'UNKNOWN_SOURCE', location: { section: 1 } }]);
    expect(result.corrections).toBe(3);
  });
});
