import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { apply, form } from '@angular/forms/signals';
import { describe, expect, it } from 'vitest';
import type { GroupPersona, LearnerGroup } from '@tandem/schemas';
import {
  emptyGroupProfileModel,
  fromLearnerGroup,
  fromScratchPrefill,
  FROM_SCRATCH,
  type GroupProfileModel,
  prefillFor,
  sectionRules,
  toGroupProfileUpdate,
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

describe('fromLearnerGroup', () => {
  it('spreads a saved profile back into the grids of the form', () => {
    const group: LearnerGroup = {
      profile: {
        groupId: '7f1c2a4e-0000-4000-8000-000000000001',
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
        softSkills: [],
        participation: 'MEDIUM',
        sources: ['TRAINER'],
        version: 3,
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      endDate: '2027-03-31',
    };

    expect(fromLearnerGroup(group)).toEqual({ ...validModel(), personaId: '' });
  });
});

describe('toGroupProfileUpdate', () => {
  it('sends the description and the version it started from', () => {
    const result = toGroupProfileUpdate(validModel(), 3);

    expect(result.success && result.data.expectedVersion).toBe(3);
    expect(result.success && result.data.description.size).toBe(10);
  });

  it('refuses a profile whose totals do not match the size', () => {
    expect(toGroupProfileUpdate({ ...validModel(), size: 12 }, 3).success).toBe(false);
  });
});

describe('sectionRules', () => {
  it('refuses a size out of bounds and a participation not chosen', () => {
    const kinds = TestBed.runInInjectionContext(() => {
      const profileForm = form(signal({ ...emptyGroupProfileModel(), size: 2 }), (path) =>
        apply(path, sectionRules),
      );
      return [profileForm.size(), profileForm.participation()].map((field) =>
        field.errors().map(({ kind }) => kind),
      );
    });
    expect(kinds).toEqual([['min'], ['required']]);
  });
});

describe('prefillFor', () => {
  const persona = {
    id: 'upskilling',
    experience: [{ range: '0-2', share: 100 }],
    backgrounds: [{ sector: 'IT', share: 100 }],
    levels: {
      target: { '0': 100, '1': 0, '2': 0, '3': 0 },
      prerequisites: { '0': 0, '1': 0, '2': 0, '3': 100 },
    },
  } as GroupPersona;

  it('prefills zeros when starting from scratch', () => {
    expect(prefillFor(FROM_SCRATCH, 10, ['DEV-LOOPS'], [], [])).toEqual(
      fromScratchPrefill(10, ['DEV-LOOPS']),
    );
  });

  it('scales the chosen persona to the group', () => {
    expect(prefillFor('upskilling', 10, [], [persona], [])?.size).toBe(10);
  });

  it('waits while the personas are not loaded', () => {
    expect(prefillFor('upskilling', 10, [], [], [])).toBeUndefined();
  });
});
