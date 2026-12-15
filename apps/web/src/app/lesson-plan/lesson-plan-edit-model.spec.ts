import type { LessonPlanProposal } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { applyEdits, toLessonPlanEditModel } from './lesson-plan-edit-model';

const source = { kind: 'MATERIAL' as const, materialId: 'dev-loops', version: 1, sectionId: 'for' };
const plan: LessonPlanProposal = {
  storyline: { context: 'Une épicerie.', hooks: [{ day: 1, sequence: 1, text: 'La caisse.' }] },
  days: [
    {
      day: 1,
      blocks: [
        {
          kind: 'THEORY',
          title: 'La boucle for',
          durationMin: 45,
          notions: ['for'],
          sources: [source],
        },
        { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
      ],
    },
  ],
};

describe('toLessonPlanEditModel', () => {
  it('keeps only what may change, and what labels it', () => {
    expect(toLessonPlanEditModel(plan)).toEqual({
      context: 'Une épicerie.',
      hooks: [{ day: 1, text: 'La caisse.' }],
      days: [
        {
          day: 1,
          blocks: [
            { kind: 'THEORY', title: 'La boucle for', durationMin: 45 },
            { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
          ],
        },
      ],
    });
  });
});

describe('applyEdits', () => {
  it('gives back the plan unchanged when nothing was edited', () => {
    expect(applyEdits(plan, toLessonPlanEditModel(plan))).toEqual(plan);
  });

  it('takes the texts (trimmed) and durations, and copies the frame back', () => {
    const edits = toLessonPlanEditModel(plan);
    edits.context = ' Une boulangerie. ';
    edits.hooks[0].text = 'Le four.';
    edits.days[0].blocks[0] = { kind: 'BREAK', title: ' Boucle for ', durationMin: 40 };

    const edited = applyEdits(plan, edits);

    expect(edited.storyline).toEqual({
      context: 'Une boulangerie.',
      hooks: [{ day: 1, sequence: 1, text: 'Le four.' }],
    });
    // The kind is the plan's: the form cannot change it.
    expect(edited.days[0].blocks[0]).toEqual({
      kind: 'THEORY',
      title: 'Boucle for',
      durationMin: 40,
      notions: ['for'],
      sources: [source],
    });
  });
});
