import type { Trainer } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { fromTrainer, toPreferencesUpdate } from './preferences-model';

const trainer: Trainer = {
  trainerId: '7a2d4c1e-3b5f-4a6d-8e9c-1f2a3b4c5d6e',
  displayName: 'Formateur Démo',
  trainings: ['DEV'],
  planPreferences: { dayLengthMin: 420, maxTheoryBlockMin: 45, breakEveryMin: 90 },
  methodComfort: [{ methodCode: 'LIVE_CODING', level: 'COMFORTABLE' }],
  excludedMethods: [{ methodCode: 'ESCAPE_GAME', reason: 'TOO_COMPLEX_TO_SET_UP' }],
};
const catalogue = [
  { code: 'ESCAPE_GAME', name: 'Escape game' },
  { code: 'LIVE_CODING', name: 'Live coding' },
  { code: 'QUIZ', name: 'Quiz de rappel' },
];

describe('fromTrainer', () => {
  it('gives one line per method of the catalogue, "not set" when in neither list', () => {
    expect(fromTrainer(trainer, catalogue)).toEqual({
      dayLengthMin: 420,
      maxTheoryBlockMin: 45,
      breakEveryMin: 90,
      methods: [
        {
          methodCode: 'ESCAPE_GAME',
          name: 'Escape game',
          choice: 'EXCLUDED',
          reason: 'TOO_COMPLEX_TO_SET_UP',
        },
        { methodCode: 'LIVE_CODING', name: 'Live coding', choice: 'COMFORTABLE', reason: '' },
        { methodCode: 'QUIZ', name: 'Quiz de rappel', choice: '', reason: '' },
      ],
    });
  });
});

describe('toPreferencesUpdate', () => {
  it('gives back the two lists, without the names or the unset methods', () => {
    const result = toPreferencesUpdate(fromTrainer(trainer, catalogue));

    expect(result.success && result.data).toEqual({
      planPreferences: trainer.planPreferences,
      methodComfort: trainer.methodComfort,
      excludedMethods: trainer.excludedMethods,
    });
  });

  it('drops the reason of a method no longer excluded', () => {
    const model = fromTrainer(trainer, catalogue);
    model.methods[0].choice = 'TO_DISCOVER';

    const result = toPreferencesUpdate(model);

    expect(result.success && result.data.excludedMethods).toEqual([]);
    expect(result.success && result.data.methodComfort).toContainEqual({
      methodCode: 'ESCAPE_GAME',
      level: 'TO_DISCOVER',
    });
  });

  it('refuses a theory block longer than the day', () => {
    const model = { ...fromTrainer(trainer, catalogue), maxTheoryBlockMin: 450 };

    expect(toPreferencesUpdate(model).success).toBe(false);
  });
});
