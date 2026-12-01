import { describe, expect, it } from 'vitest';
import {
  LessonPlanProposalSchema,
  LessonPlanSettingsSchema,
  type LessonPlanProposal,
  type LessonPlanSettings,
} from './lesson-plan.js';

const validProposal = (): LessonPlanProposal => ({
  storyline: {
    context: 'Les apprenants construisent l’application de réservation d’une agence de voyage.',
    hooks: [{ day: 1, sequence: 1, text: 'Retour à l’agence de voyage.' }],
  },
  content: [
    {
      day: 1,
      blocks: [
        { kind: 'ACTIVITY', title: 'Brise-glace', durationMin: 15, activityCode: 'ICE_BREAKER' },
        { kind: 'THEORY', title: 'Les boucles', durationMin: 45, notions: ['boucle for'] },
        { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
        { kind: 'BREAK', title: 'Pause', durationMin: 15 },
        { kind: 'RECAP', title: 'Récap', durationMin: 15, notions: ['boucle for'] },
      ],
    },
  ],
});

const validSettings = (): LessonPlanSettings => ({
  theoryDurationMin: 120,
  dayLengthMin: 420,
  maxTheoryBlockMin: 45,
  breakEveryMin: 90,
  imposedActivities: ['ICE_BREAKER'],
});

const issuesOf = (input: unknown) =>
  LessonPlanProposalSchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.')) ??
  [];

describe('LessonPlanProposalSchema', () => {
  it('accepts a valid proposal', () => {
    expect(LessonPlanProposalSchema.safeParse(validProposal()).success).toBe(true);
  });

  it('leaves durations to the domain rules: a 0 min block has a valid shape', () => {
    const proposal = validProposal();
    proposal.content[0]!.blocks[2] = { kind: 'PRACTICE', title: 'Exercice', durationMin: 0 };

    expect(LessonPlanProposalSchema.safeParse(proposal).success).toBe(true);
  });

  it('rejects a block of an unknown kind', () => {
    const proposal = validProposal();
    proposal.content[0]!.blocks[2] = { kind: 'LUNCH', title: 'Midi', durationMin: 60 } as never;

    expect(issuesOf(proposal)).toEqual(['content.0.blocks.2.kind']);
  });

  it('rejects an activity without its code', () => {
    const proposal = validProposal();
    proposal.content[0]!.blocks[0] = {
      kind: 'ACTIVITY',
      title: 'Brise-glace',
      durationMin: 15,
    } as never;

    expect(issuesOf(proposal)).toEqual(['content.0.blocks.0.activityCode']);
  });

  it('rejects notions on a practice block', () => {
    const proposal = validProposal();
    proposal.content[0]!.blocks[2] = {
      kind: 'PRACTICE',
      title: 'Exercice',
      durationMin: 30,
      notions: ['boucle for'],
    } as never;

    expect(issuesOf(proposal)).toEqual(['content.0.blocks.2']);
  });

  it('rejects a proposal without a storyline', () => {
    const { content } = validProposal();

    expect(issuesOf({ content })).toEqual(['storyline']);
  });
});

describe('LessonPlanSettingsSchema', () => {
  it('accepts valid settings', () => {
    expect(LessonPlanSettingsSchema.safeParse(validSettings()).success).toBe(true);
  });

  it('rejects a setting of 0 min: settings come from the app, a wrong value is a bug', () => {
    const settings = { ...validSettings(), breakEveryMin: 0 };

    expect(LessonPlanSettingsSchema.safeParse(settings).error?.issues[0]?.path).toEqual([
      'breakEveryMin',
    ]);
  });

  it('rejects a blank imposed activity code', () => {
    const settings = { ...validSettings(), imposedActivities: [' '] };

    expect(LessonPlanSettingsSchema.safeParse(settings).error?.issues[0]?.path).toEqual([
      'imposedActivities',
      0,
    ]);
  });

  it('rejects an imposed activity listed twice', () => {
    const settings = { ...validSettings(), imposedActivities: ['ICE_BREAKER', 'ICE_BREAKER'] };

    expect(LessonPlanSettingsSchema.safeParse(settings).error?.issues[0]?.path).toEqual([
      'imposedActivities',
    ]);
  });
});
