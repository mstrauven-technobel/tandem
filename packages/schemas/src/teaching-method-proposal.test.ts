import { describe, expect, it } from 'vitest';
import {
  TeachingMethodProposalSchema,
  TeachingMethodRequestSchema,
} from './teaching-method-proposal.js';
import { MAX_TEACHING_METHOD_DURATION_MIN } from './limits.js';

const proposal = {
  methodCode: 'ROLE_PLAY',
  title: 'La boucle while en jeu de rôle',
  justification: {
    text: 'Un groupe peu participatif entre dans la notion par une situation concrète.',
    sources: [
      { kind: 'MATERIAL', materialId: 'dev-loops', version: 1, sectionId: 'concept-while-loop' },
    ],
  },
  steps: [
    { title: 'Mise en situation', durationMin: 10, instructions: 'Présenter le distributeur.' },
    { title: 'Jeu de rôle', durationMin: 20, instructions: 'Un apprenant joue la condition.' },
  ],
  materials: ['Tableau blanc'],
  variant: 'En binômes, sans tableau.',
  content: [
    {
      title: 'La boucle while',
      text: 'La boucle while répète son bloc tant que la condition est vraie.',
      sources: [{ kind: 'DOCUMENT', documentId: 'doc-1', page: 3 }],
    },
  ],
};

describe('TeachingMethodProposalSchema', () => {
  it('accepts a full proposal, with its matter and its sources', () => {
    expect(TeachingMethodProposalSchema.parse(proposal)).toEqual(proposal);
  });

  it('leaves the business rules to the domain: an empty matter or a 0 min step is a valid shape', () => {
    const shapeOnly = {
      ...proposal,
      steps: [{ title: 'Pause', durationMin: 0, instructions: '' }],
      content: [],
    };

    expect(TeachingMethodProposalSchema.safeParse(shapeOnly).success).toBe(true);
  });

  it('rejects an unknown key, so that a misspelt field is not silently dropped', () => {
    expect(TeachingMethodProposalSchema.safeParse({ ...proposal, notes: 'x' }).success).toBe(false);
  });

  it('rejects a section without sources', () => {
    const sectionWithoutSources = { title: 'La boucle while', text: 'Elle répète son bloc.' };

    expect(
      TeachingMethodProposalSchema.safeParse({ ...proposal, content: [sectionWithoutSources] })
        .success,
    ).toBe(false);
  });
});

describe('TeachingMethodRequestSchema', () => {
  const request = { trainingCode: 'DEV', notion: 'La boucle while', durationMin: 30 };

  it('accepts a request without group nor document (a standard card)', () => {
    expect(TeachingMethodRequestSchema.safeParse(request).success).toBe(true);
  });

  it.each([
    ['a duration longer than half a day', { durationMin: MAX_TEACHING_METHOD_DURATION_MIN + 1 }],
    ['a notion longer than 200 characters', { notion: 'x'.repeat(201) }],
    ['a one-letter notion, shorter than a search accepts', { notion: ' C ' }],
    ['a trainer id, which comes from the session only', { trainerId: 'someone-else' }],
  ])('rejects %s', (_case, change) => {
    expect(TeachingMethodRequestSchema.safeParse({ ...request, ...change }).success).toBe(false);
  });
});
