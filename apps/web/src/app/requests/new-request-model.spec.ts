import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { describe, expect, it } from 'vitest';
import {
  activitiesLabel,
  defaultTheoryMin,
  emptyRequest,
  generatingLabel,
  kindDescription,
  kindLabel,
  newRequestRules,
  type NewRequestModel,
  toLessonPlanRequest,
  toTeachingMethodRequest,
} from './new-request-model';

const groupId = '3f1e2d4c-5b6a-4c7d-8e9f-0a1b2c3d4e5f';
const filled: NewRequestModel = {
  ...emptyRequest(),
  trainingCode: 'DEV',
  notion: ' La boucle while ',
  groupId,
};

describe('defaultTheoryMin', () => {
  it('gives 2 h 30 of theory per day, as the API does', () => {
    expect(defaultTheoryMin(1)).toBe(150);
    expect(defaultTheoryMin(3)).toBe(450);
  });
});

describe('emptyRequest', () => {
  it('starts a plan from the defaults: one day, 2 h 30 of theory', () => {
    expect(emptyRequest()).toMatchObject({ dayCount: 1, theoryDurationMin: 150 });
  });
});

describe('toTeachingMethodRequest', () => {
  it('sends the context and the duration, the notion trimmed, no plan setting', () => {
    const result = toTeachingMethodRequest(filled);

    expect(result.success && result.data).toEqual({
      trainingCode: 'DEV',
      notion: 'La boucle while',
      groupId,
      durationMin: 30,
      withExercises: false,
    });
  });

  it('sends the imported PDF chosen, and leaves it out when there is none', () => {
    const documentId = '7f1c2a4e-0000-4000-8000-000000000001';

    const withDocument = toTeachingMethodRequest({ ...filled, referenceDocumentId: documentId });
    const without = toTeachingMethodRequest(filled);

    expect(withDocument.success && withDocument.data.referenceDocumentId).toBe(documentId);
    expect(without.success && without.data).not.toHaveProperty('referenceDocumentId');
  });

  it('leaves the group out when there is none', () => {
    const result = toTeachingMethodRequest({ ...filled, groupId: '' });

    expect(result.success && result.data).not.toHaveProperty('groupId');
  });

  it('sends the exercises, on the notion only', () => {
    const result = toTeachingMethodRequest({ ...filled, withExercises: true });

    expect(result.success && result.data).toMatchObject({ withExercises: true });
    expect(result.success && result.data).not.toHaveProperty('competencyCode');
  });
});

describe('toLessonPlanRequest', () => {
  const plan: NewRequestModel = {
    ...filled,
    dayCount: 2,
    theoryDurationMin: 240,
    dayLengthMin: 360,
    maxTheoryBlockMin: 30,
    breakEveryMin: 60,
    imposedActivities: ['QUIZ'],
  };

  it('leaves the durations to the preferences unless changed for this request', () => {
    const result = toLessonPlanRequest(plan, false);

    expect(result.success && result.data).toEqual({
      trainingCode: 'DEV',
      notion: 'La boucle while',
      groupId,
      dayCount: 2,
      theoryDurationMin: 240,
      imposedActivities: ['QUIZ'],
    });
  });

  it('sends the durations changed for this request', () => {
    const result = toLessonPlanRequest(plan, true);

    expect(result.success && result.data).toMatchObject({
      dayLengthMin: 360,
      maxTheoryBlockMin: 30,
      breakEveryMin: 60,
    });
  });

  it('refuses more days than a plan may have', () => {
    expect(toLessonPlanRequest({ ...plan, dayCount: 6 }, false).success).toBe(false);
  });
});

describe('newRequestRules', () => {
  /** The error kinds of each field, once the rules have run on the model. */
  const errorsOf = (model: NewRequestModel, maxTheoryMin?: number, ownDurations = false) =>
    TestBed.runInInjectionContext(() => {
      const requestForm = form(
        signal(model),
        newRequestRules({ maxTheoryMin: () => maxTheoryMin, ownDurations: () => ownDurations }),
      );
      const kinds = (field: keyof NewRequestModel) =>
        requestForm[field]()
          .errors()
          .map(({ kind }) => kind);
      return {
        notion: kinds('notion'),
        durationMin: kinds('durationMin'),
        theoryDurationMin: kinds('theoryDurationMin'),
        dayLengthMin: kinds('dayLengthMin'),
      };
    });

  it('counts the notion without its spaces, as the API', () => {
    expect(errorsOf({ ...filled, kind: 'TEACHING_METHOD', notion: '  a  ' }).notion).toEqual([
      'tooShort',
    ]);
  });

  it('checks only the fields of the chosen kind', () => {
    const plan = { ...filled, kind: 'LESSON_PLAN' as const, durationMin: 2.5 };
    expect(errorsOf(plan).durationMin).toEqual([]);
    expect(errorsOf({ ...plan, kind: 'TEACHING_METHOD' }).durationMin).toEqual(['notInteger']);
  });

  it('refuses more theory than the days can hold', () => {
    const plan = { ...filled, kind: 'LESSON_PLAN' as const, theoryDurationMin: 500 };
    expect(errorsOf(plan, 420).theoryDurationMin).toEqual(['longerThanDays']);
    expect(errorsOf(plan, undefined).theoryDurationMin).toEqual([]);
  });

  it('checks the durations only when changed for this request', () => {
    const plan = { ...filled, kind: 'LESSON_PLAN' as const };
    expect(errorsOf(plan).dayLengthMin).toEqual([]);
    expect(errorsOf(plan, undefined, true).dayLengthMin).not.toEqual([]);
  });
});

describe('the texts of the request', () => {
  it('names and describes the chosen kind, nothing before a choice', () => {
    expect(kindLabel('LESSON_PLAN')).toBe('Plan de cours');
    expect(kindDescription('TEACHING_METHOD')).toContain('méthode');
    expect(kindLabel('')).toBe('');
    expect(kindDescription('')).toBe('');
  });

  it('says what is being generated', () => {
    expect(generatingLabel('LESSON_PLAN')).toBe('du plan');
    expect(generatingLabel('TEACHING_METHOD')).toBe('de la fiche');
  });

  it('lists the imposed activities, or says there are none', () => {
    expect(activitiesLabel([])).toBe('aucune');
    expect(activitiesLabel(['QUIZ'])).not.toBe('aucune');
  });
});
