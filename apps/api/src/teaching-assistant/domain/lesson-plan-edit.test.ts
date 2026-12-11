import type { LessonPlanProposal } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { keepsLessonPlanFrame } from './lesson-plan-edit.js';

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
        { kind: 'ACTIVITY', title: 'Quiz', durationMin: 15, activityCode: 'QUIZ' },
      ],
    },
  ],
};
/** A deep copy changed by `change`. */
const edit = (change: (copy: LessonPlanProposal) => void) => {
  const copy = structuredClone(plan);
  change(copy);
  return copy;
};

describe('keepsLessonPlanFrame', () => {
  it('accepts changed texts and durations', () => {
    const edited = edit((copy) => {
      copy.storyline.context = 'Une boulangerie.';
      copy.storyline.hooks[0]!.text = 'Le four.';
      copy.days[0]!.blocks[0]!.title = 'Boucle for';
      copy.days[0]!.blocks[0]!.durationMin = 40;
    });

    expect(keepsLessonPlanFrame(plan, edited)).toBe(true);
  });

  it.each([
    ['a block removed', (copy: LessonPlanProposal) => copy.days[0]!.blocks.pop()],
    ['blocks swapped', (copy: LessonPlanProposal) => copy.days[0]!.blocks.reverse()],
    [
      'a block of another kind',
      (copy: LessonPlanProposal) => {
        copy.days[0]!.blocks[1] = { kind: 'BREAK', title: 'Exercice', durationMin: 30 };
      },
    ],
    [
      'another source',
      (copy: LessonPlanProposal) => {
        const block = copy.days[0]!.blocks[0]!;
        if (block.kind === 'THEORY') block.sources = [{ ...source, sectionId: 'while' }];
      },
    ],
    [
      'another notion',
      (copy: LessonPlanProposal) => {
        const block = copy.days[0]!.blocks[0]!;
        if (block.kind === 'THEORY') block.notions = ['while'];
      },
    ],
    [
      'another activity',
      (copy: LessonPlanProposal) => {
        const block = copy.days[0]!.blocks[2]!;
        if (block.kind === 'ACTIVITY') block.activityCode = 'KATA';
      },
    ],
    ['a day renumbered', (copy: LessonPlanProposal) => (copy.days[0]!.day = 2)],
    ['a hook moved', (copy: LessonPlanProposal) => (copy.storyline.hooks[0]!.day = 2)],
    [
      'a hook added',
      (copy: LessonPlanProposal) =>
        copy.storyline.hooks.push({ day: 1, sequence: 2, text: 'Plus.' }),
    ],
  ])('refuses %s', (_case, change) => {
    expect(keepsLessonPlanFrame(plan, edit(change))).toBe(false);
  });
});
