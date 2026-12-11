import { describe, expect, it } from 'vitest';
import {
  toTrainerPromptContext,
  toTrainerSummary,
  TrainerPreferencesUpdateSchema,
  TrainerSchema,
  TrainerSummarySchema,
  type Trainer,
} from './trainer.js';

const validTrainer = (): Trainer => ({
  trainerId: '7a2d4c1e-3b5f-4a6d-8e9c-1f2a3b4c5d6e',
  displayName: 'Formateur Démo',
  trainings: ['DEV'],
  planPreferences: { maxTheoryBlockMin: 45, dayLengthMin: 420, breakEveryMin: 90 },
  methodComfort: [
    { methodCode: 'PEER_PROGRAMMING', level: 'COMFORTABLE' },
    { methodCode: 'ROLE_PLAY', level: 'TO_DISCOVER' },
  ],
  excludedMethods: [{ methodCode: 'ESCAPE_GAME', reason: 'TOO_COMPLEX_TO_SET_UP' }],
});

const issuesOf = (input: unknown) =>
  TrainerSchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('TrainerSchema', () => {
  it('accepts a valid trainer', () => {
    expect(TrainerSchema.safeParse(validTrainer()).success).toBe(true);
  });

  it('accepts an excluded method without a reason', () => {
    const trainer = { ...validTrainer(), excludedMethods: [{ methodCode: 'ESCAPE_GAME' }] };

    expect(TrainerSchema.safeParse(trainer).success).toBe(true);
  });

  it('rejects a free-text exclusion reason', () => {
    const trainer = {
      ...validTrainer(),
      excludedMethods: [
        { methodCode: 'ESCAPE_GAME', reason: 'Mon groupe de mars était difficile' },
      ],
    };

    expect(issuesOf(trainer)).toEqual(['excludedMethods.0.reason']);
  });

  it('rejects a method that is both excluded and given a comfort level', () => {
    const trainer = { ...validTrainer(), excludedMethods: [{ methodCode: 'ROLE_PLAY' }] };

    expect(issuesOf(trainer)).toEqual(['excludedMethods.0.methodCode']);
  });

  it('rejects a method given two comfort levels', () => {
    const trainer = {
      ...validTrainer(),
      methodComfort: [
        { methodCode: 'ROLE_PLAY', level: 'COMFORTABLE' },
        { methodCode: 'ROLE_PLAY', level: 'TO_DISCOVER' },
      ],
    };

    expect(issuesOf(trainer)).toEqual(['methodComfort']);
  });

  it('rejects a preference of 0 min', () => {
    const trainer = {
      ...validTrainer(),
      planPreferences: { ...validTrainer().planPreferences, breakEveryMin: 0 },
    };

    expect(issuesOf(trainer)).toEqual(['planPreferences.breakEveryMin']);
  });

  it('rejects an email in V1: it only arrives with SSO in V3', () => {
    expect(issuesOf({ ...validTrainer(), email: 'formateur@example.org' })).toEqual(['']);
  });

  it('rejects a trainer without any training', () => {
    expect(issuesOf({ ...validTrainer(), trainings: [] })).toEqual(['trainings']);
  });
});

describe('trainer preferences', () => {
  const withPreferences = (planPreferences: Partial<Trainer['planPreferences']>) => ({
    ...validTrainer(),
    planPreferences: { ...validTrainer().planPreferences, ...planPreferences },
  });

  it('accepts a theory block as long as the day', () => {
    expect(issuesOf(withPreferences({ dayLengthMin: 45, breakEveryMin: 45 }))).toEqual([]);
  });

  it('rejects a theory block longer than the day', () => {
    expect(
      issuesOf(withPreferences({ dayLengthMin: 60, maxTheoryBlockMin: 61, breakEveryMin: 60 })),
    ).toEqual(['planPreferences.maxTheoryBlockMin']);
  });

  it('rejects a stretch without a break longer than the day', () => {
    expect(
      issuesOf(withPreferences({ dayLengthMin: 60, maxTheoryBlockMin: 45, breakEveryMin: 61 })),
    ).toEqual(['planPreferences.breakEveryMin']);
  });

  it('rejects a day longer than 600 min', () => {
    expect(issuesOf(withPreferences({ dayLengthMin: 601 }))).toEqual([
      'planPreferences.dayLengthMin',
    ]);
  });
});

describe('TrainerPreferencesUpdateSchema', () => {
  const update = () => {
    const { planPreferences, methodComfort, excludedMethods } = validTrainer();
    return { planPreferences, methodComfort, excludedMethods };
  };

  it('accepts the preferences of a valid trainer, without their identity', () => {
    expect(TrainerPreferencesUpdateSchema.safeParse(update()).success).toBe(true);
  });

  it('refuses an identity field: a trainer only changes their own preferences', () => {
    const result = TrainerPreferencesUpdateSchema.safeParse({ ...update(), displayName: 'Bob' });

    expect(result.success).toBe(false);
  });

  it('refuses a method both excluded and rated, as the profile does', () => {
    const result = TrainerPreferencesUpdateSchema.safeParse({
      ...update(),
      methodComfort: [{ methodCode: 'ROLE_PLAY', level: 'COMFORTABLE' }],
      excludedMethods: [{ methodCode: 'ROLE_PLAY' }],
    });

    expect(result.error?.issues.map(({ path }) => path.join('.'))).toEqual([
      'excludedMethods.0.methodCode',
    ]);
  });
});

describe('closed values and identifiers', () => {
  it('rejects an unknown comfort level', () => {
    const trainer = {
      ...validTrainer(),
      methodComfort: [{ methodCode: 'ROLE_PLAY', level: 'EXPERT' }],
    };

    expect(issuesOf(trainer)).toEqual(['methodComfort.0.level']);
  });

  it('rejects a trainer id typed by a user: ids are generated by the server', () => {
    expect(issuesOf({ ...validTrainer(), trainerId: 'jean-dupont' })).toEqual(['trainerId']);
  });

  it('rejects a method code longer than 40 characters', () => {
    const trainer = { ...validTrainer(), excludedMethods: [{ methodCode: 'A'.repeat(41) }] };

    expect(issuesOf(trainer)).toEqual(['excludedMethods.0.methodCode']);
  });
});

describe('views of a trainer', () => {
  it('shows a manager neither the comfort levels nor the excluded methods', () => {
    const summary = toTrainerSummary(validTrainer());

    expect(Object.keys(summary).sort()).toEqual(['displayName', 'trainerId', 'trainings']);
    expect(TrainerSummarySchema.safeParse(summary).success).toBe(true);
  });

  it('sends the LLM neither the id nor the name of the trainer', () => {
    expect(Object.keys(toTrainerPromptContext(validTrainer())).sort()).toEqual([
      'excludedMethods',
      'methodComfort',
      'planPreferences',
      'trainings',
    ]);
  });
});
