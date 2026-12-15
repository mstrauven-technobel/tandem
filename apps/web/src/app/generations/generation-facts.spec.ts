import type { GenerationDetail } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { provideDates } from '../shared/dates';
import { changeLines, changesTitle, generationFacts, withSolutionStatus } from './generation-facts';

const card = {
  generationId: 'g-1',
  kind: 'TEACHING_METHOD',
  trainingCode: 'DEV',
  createdAt: '2026-12-10T09:00:00.000Z',
  changes: { materials: [], profile: null },
  teachingMethod: {
    generationId: 'g-1',
    proposal: {
      exercises: [{ solutionStatus: 'TO_VERIFY' }, { solutionStatus: 'TO_VERIFY' }],
    },
    remainingErrors: [],
  },
} as unknown as GenerationDetail;

describe('generationFacts', () => {
  it('says the kind, the training, the group and the creation day in one line', () => {
    provideDates(); // registers the locale data of fr-BE, as for the app
    expect(generationFacts(card, 'Sans groupe (version standard)', 'fr-BE')).toBe(
      'Fiche méthode · DEV · Sans groupe (version standard) · créée le 10/12/2026',
    );
  });
});

describe('changeLines', () => {
  it('writes one line per changed material, then the profile', () => {
    expect(
      changeLines({
        materials: [{ materialId: 'm', title: 'Les boucles', citedVersion: 1, currentVersion: 3 }],
        profile: { citedVersion: 2, currentVersion: 4 },
      }),
    ).toEqual([
      'Support « Les boucles » : construit sur la v1, support en v3.',
      'Profil du groupe : construit sur la v2, profil en v4.',
    ]);
  });

  it('writes nothing when nothing changed', () => {
    expect(changeLines({ materials: [], profile: null })).toEqual([]);
  });
});

describe('changesTitle', () => {
  it('names a plan or a card', () => {
    expect(changesTitle('LESSON_PLAN')).toBe('Ce qui a changé depuis ce plan');
    expect(changesTitle('TEACHING_METHOD')).toBe('Ce qui a changé depuis cette fiche');
  });
});

describe('withSolutionStatus', () => {
  it('changes only the solution of the exercise, counted from 1', () => {
    const updated = withSolutionStatus(card, 2, 'VERIFIED');
    expect(
      updated.kind === 'TEACHING_METHOD' &&
        updated.teachingMethod.proposal.exercises?.map(({ solutionStatus }) => solutionStatus),
    ).toEqual(['TO_VERIFY', 'VERIFIED']);
  });

  it('leaves a lesson plan as it is', () => {
    const plan = { kind: 'LESSON_PLAN' } as GenerationDetail;
    expect(withSolutionStatus(plan, 1, 'VERIFIED')).toBe(plan);
  });
});
