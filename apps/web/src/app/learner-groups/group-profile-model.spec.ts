import { describe, expect, it } from 'vitest';
import {
  emptyGroupProfileModel,
  fromScratchPrefill,
  type GroupProfileModel,
  sectionsToCorrect,
  toNewLearnerGroup,
  withPrefill,
} from './group-profile-model';

/** A 10-learner group with every total right. */
const validModel = (): GroupProfileModel => {
  const model = withPrefill(
    { ...emptyGroupProfileModel(), trainingCode: 'DEV', personaId: 'beginner' },
    {
      size: 10,
      backgrounds: [
        { sector: 'NO_EXPERIENCE', count: 7 },
        { sector: 'OTHER', count: 3 },
      ],
      experience: [
        { range: '0-2', count: 8 },
        { range: '3-5', count: 2 },
      ],
      competencies: [{ code: 'DEV-LOOPS', levels: { '0': 8, '1': 2, '2': 0, '3': 0, unknown: 0 } }],
    },
  );
  return { ...model, endDate: '2027-03-31', participation: 'MEDIUM' };
};

describe('withPrefill', () => {
  it('replaces the prefilled counts and keeps what the trainer entered', () => {
    const before = { ...emptyGroupProfileModel(), participation: 'HIGH' as const };
    before.softSkills.TEAMWORK = 4;
    before.backgrounds.IT = 5;

    const after = withPrefill(before, {
      size: 6,
      backgrounds: [{ sector: 'OTHER', count: 6 }],
      experience: [{ range: '11+', count: 6 }],
      competencies: [],
    });

    expect(after.backgrounds.IT).toBe(0);
    expect(after.backgrounds.OTHER).toBe(6);
    expect(after.experience['11+']).toBe(6);
    expect(after.size).toBe(6);
    expect(after.participation).toBe('HIGH');
    expect(after.softSkills.TEAMWORK).toBe(4);
  });
});

describe('toNewLearnerGroup', () => {
  it('sends the non-zero counts only, and never the persona', () => {
    const model = validModel();
    model.softSkills.TEAMWORK = 3;

    const result = toNewLearnerGroup(model);

    expect(result.data).toEqual({
      description: {
        trainingCode: 'DEV',
        size: 10,
        backgrounds: [
          { sector: 'NO_EXPERIENCE', count: 7 },
          { sector: 'OTHER', count: 3 },
        ],
        experience: [
          { range: '0-2', count: 8 },
          { range: '3-5', count: 2 },
        ],
        competencies: [
          { code: 'DEV-LOOPS', levels: { '0': 8, '1': 2, '2': 0, '3': 0, unknown: 0 } },
        ],
        softSkills: [{ code: 'TEAMWORK', count: 3 }],
        participation: 'MEDIUM',
      },
      endDate: '2027-03-31',
    });
    expect(JSON.stringify(result.data)).not.toContain('beginner');
  });

  it('refuses a profile whose totals do not match the size', () => {
    const model = validModel();
    model.experience['0-2'] = 7;

    expect(toNewLearnerGroup(model).success).toBe(false);
  });
});

describe('sectionsToCorrect', () => {
  it('is empty for a valid profile', () => {
    expect(sectionsToCorrect(validModel())).toEqual([]);
  });

  it('names each section to correct once, in French', () => {
    const model = validModel();
    model.backgrounds.IT = 1; // A minority of one, and a wrong total.
    model.softSkills.TEAMWORK = 1;
    model.endDate = '';

    expect(sectionsToCorrect(model)).toEqual([
      'Secteurs d’origine',
      'Soft skills',
      'Date de fin de session',
    ]);
  });
});

describe('fromScratchPrefill', () => {
  it('lists only the targeted competencies, every count at 0', () => {
    const model = withPrefill(emptyGroupProfileModel(), fromScratchPrefill(8, ['DEV-LOOPS']));

    expect(model.size).toBe(8);
    expect(model.competencies).toEqual([
      { code: 'DEV-LOOPS', levels: { '0': 0, '1': 0, '2': 0, '3': 0, unknown: 0 } },
    ]);
    expect(Object.values(model.backgrounds).every((count) => count === 0)).toBe(true);
    expect(Object.values(model.experience).every((count) => count === 0)).toBe(true);
  });
});
