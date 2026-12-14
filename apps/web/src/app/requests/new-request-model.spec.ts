import { describe, expect, it } from 'vitest';
import {
  defaultTheoryMin,
  emptyRequest,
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

  it('sends the exercises with the competency chosen', () => {
    const result = toTeachingMethodRequest({
      ...filled,
      withExercises: true,
      competencyCode: 'DEV-LOOPS',
    });

    expect(result.success && result.data).toMatchObject({
      withExercises: true,
      competencyCode: 'DEV-LOOPS',
    });
  });

  it('leaves out a competency chosen before the box was unticked', () => {
    const result = toTeachingMethodRequest({ ...filled, competencyCode: 'DEV-LOOPS' });

    expect(result.success && result.data).not.toHaveProperty('competencyCode');
  });

  it('refuses exercises without a competency', () => {
    expect(toTeachingMethodRequest({ ...filled, withExercises: true }).success).toBe(false);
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
