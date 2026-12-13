import { describe, expect, it } from 'vitest';
import {
  LessonPlanProposalSchema,
  LessonPlanRequestSchema,
  LessonPlanSettingsSchema,
  type LessonPlanProposal,
  type LessonPlanSettings,
} from './lesson-plan.js';

const validProposal = (): LessonPlanProposal => ({
  storyline: {
    context: 'Les apprenants construisent l’application de réservation d’une agence de voyage.',
    hooks: [{ day: 1, sequence: 1, text: 'Retour à l’agence de voyage.' }],
  },
  days: [
    {
      day: 1,
      blocks: [
        { kind: 'ACTIVITY', title: 'Brise-glace', durationMin: 15, activityCode: 'ICE_BREAKER' },
        {
          kind: 'THEORY',
          title: 'Les boucles',
          durationMin: 45,
          notions: ['boucle for'],
          sources: [
            { kind: 'MATERIAL', materialId: 'dev-loops', version: 2, sectionId: 'concept-for' },
          ],
        },
        { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
        { kind: 'BREAK', title: 'Pause', durationMin: 15 },
        { kind: 'RECAP', title: 'Récap', durationMin: 15, notions: ['boucle for'] },
      ],
    },
  ],
});

const validSettings = (): LessonPlanSettings => ({
  dayCount: 1,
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
    proposal.days[0]!.blocks[2] = { kind: 'PRACTICE', title: 'Exercice', durationMin: 0 };

    expect(LessonPlanProposalSchema.safeParse(proposal).success).toBe(true);
  });

  it('rejects a block of an unknown kind', () => {
    const proposal = validProposal();
    proposal.days[0]!.blocks[2] = { kind: 'LUNCH', title: 'Midi', durationMin: 60 } as never;

    expect(issuesOf(proposal)).toEqual(['days.0.blocks.2.kind']);
  });

  it('rejects an activity without its code', () => {
    const proposal = validProposal();
    proposal.days[0]!.blocks[0] = {
      kind: 'ACTIVITY',
      title: 'Brise-glace',
      durationMin: 15,
    } as never;

    expect(issuesOf(proposal)).toEqual(['days.0.blocks.0.activityCode']);
  });

  it('rejects an activity code the list does not have', () => {
    const proposal = validProposal();
    proposal.days[0]!.blocks[0] = {
      kind: 'ACTIVITY',
      title: 'Brise-glace',
      durationMin: 15,
      activityCode: 'ROLE_PLAY',
    } as never;

    expect(issuesOf(proposal)).toEqual(['days.0.blocks.0.activityCode']);
  });

  it('rejects notions on a practice block', () => {
    const proposal = validProposal();
    proposal.days[0]!.blocks[2] = {
      kind: 'PRACTICE',
      title: 'Exercice',
      durationMin: 30,
      notions: ['boucle for'],
    } as never;

    expect(issuesOf(proposal)).toEqual(['days.0.blocks.2']);
  });

  it('rejects a proposal without a storyline', () => {
    const { days } = validProposal();

    expect(issuesOf({ days })).toEqual(['storyline']);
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

  it('rejects an imposed activity outside the closed list: never free text (ADR-0012)', () => {
    const settings = { ...validSettings(), imposedActivities: ['Atelier pour Julie D.'] };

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

describe('LessonPlanSettingsSchema: theory against the days', () => {
  it('accepts as much theory as the days hold, and rejects one minute more', () => {
    const settings = { ...validSettings(), dayCount: 2, dayLengthMin: 420 };

    expect(
      LessonPlanSettingsSchema.safeParse({ ...settings, theoryDurationMin: 840 }).success,
    ).toBe(true);
    expect(
      LessonPlanSettingsSchema.safeParse({ ...settings, theoryDurationMin: 841 }).error?.issues[0]
        ?.path,
    ).toEqual(['theoryDurationMin']);
  });
});

describe('LessonPlanSettingsSchema: dayCount (ADR-0012)', () => {
  it('accepts 1 to 5 days', () => {
    for (const dayCount of [1, 5]) {
      expect(LessonPlanSettingsSchema.safeParse({ ...validSettings(), dayCount }).success).toBe(
        true,
      );
    }
  });

  it('refuses 0 days, 6 days and half a day', () => {
    for (const dayCount of [0, 6, 1.5]) {
      expect(LessonPlanSettingsSchema.safeParse({ ...validSettings(), dayCount }).success).toBe(
        false,
      );
    }
  });
});

describe('LessonPlanProposalSchema: theory sources (ADR-0012)', () => {
  it('refuses a theory block without its sources field', () => {
    const proposal = validProposal();
    proposal.days[0]!.blocks[1] = {
      kind: 'THEORY',
      title: 'Les boucles',
      durationMin: 45,
      notions: ['boucle for'],
    } as never;

    expect(issuesOf(proposal)).toContain('days.0.blocks.1.sources');
  });

  it('leaves an empty source list to the domain rule THEORY_SOURCE_MISSING', () => {
    const proposal = validProposal();
    const block = proposal.days[0]!.blocks[1]!;
    if (block.kind !== 'THEORY') throw new Error('expected a theory block');
    block.sources = [];

    expect(LessonPlanProposalSchema.safeParse(proposal).success).toBe(true);
  });
});

describe('LessonPlanRequestSchema (ADR-0012)', () => {
  const minimal = { trainingCode: 'DEV', notion: 'Les boucles' };

  it('accepts a request without any setting: they come from the preferences and defaults (CA3)', () => {
    expect(LessonPlanRequestSchema.safeParse(minimal).success).toBe(true);
  });

  it('accepts every optional setting', () => {
    const request = {
      ...minimal,
      groupId: '0b9d2f4e-1c3a-4e5b-9f6d-7a8b9c0d1e2f',
      dayCount: 3,
      theoryDurationMin: 450,
      dayLengthMin: 420,
      maxTheoryBlockMin: 45,
      breakEveryMin: 90,
      imposedActivities: ['ICE_BREAKER'],
    };

    expect(LessonPlanRequestSchema.parse(request)).toEqual(request);
  });

  it('refuses an empty or one-letter notion, more than 5 days and an unknown field', () => {
    expect(LessonPlanRequestSchema.safeParse({ ...minimal, notion: ' ' }).success).toBe(false);
    expect(LessonPlanRequestSchema.safeParse({ ...minimal, notion: ' C ' }).success).toBe(false);
    expect(LessonPlanRequestSchema.safeParse({ ...minimal, dayCount: 6 }).success).toBe(false);
    expect(LessonPlanRequestSchema.safeParse({ ...minimal, trainerId: 'x' }).success).toBe(false);
  });
});
