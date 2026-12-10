import type { LessonPlanRequest, TrainerPreferences } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { completeLessonPlanSettings } from './lesson-plan-settings.js';

const preferences: TrainerPreferences = {
  dayLengthMin: 420,
  maxTheoryBlockMin: 45,
  breakEveryMin: 90,
};
const request: LessonPlanRequest = { trainingCode: 'DEV', notion: 'La boucle while' };

describe('completeLessonPlanSettings', () => {
  it('gives valid settings without any setting in the request (CA3)', () => {
    expect(completeLessonPlanSettings(request, preferences)).toEqual({
      dayCount: 1,
      theoryDurationMin: 150,
      dayLengthMin: 420,
      maxTheoryBlockMin: 45,
      breakEveryMin: 90,
      imposedActivities: [],
    });
  });

  it('computes the default theory on the requested day count', () => {
    expect(completeLessonPlanSettings({ ...request, dayCount: 3 }, preferences)).toMatchObject({
      dayCount: 3,
      theoryDurationMin: 450,
    });
  });

  it('lets the request override the trainer preferences', () => {
    const settings = completeLessonPlanSettings(
      {
        ...request,
        theoryDurationMin: 90,
        dayLengthMin: 360,
        maxTheoryBlockMin: 30,
        breakEveryMin: 60,
        imposedActivities: ['QUIZ'],
      },
      preferences,
    );

    expect(settings).toEqual({
      dayCount: 1,
      theoryDurationMin: 90,
      dayLengthMin: 360,
      maxTheoryBlockMin: 30,
      breakEveryMin: 60,
      imposedActivities: ['QUIZ'],
    });
  });

  it('refuses the default theory when the trainer days are too short for it', () => {
    // 150 min of theory by default, in a day of 120 min: no plan could be valid.
    expect(completeLessonPlanSettings(request, { ...preferences, dayLengthMin: 120 })).toBeNull();
  });

  it('refuses a request that contradicts the preferences it completes', () => {
    // Each value is valid alone; a 60-minute block does not fit in the 45-minute day asked.
    expect(
      completeLessonPlanSettings(
        { ...request, dayLengthMin: 45 },
        {
          ...preferences,
          maxTheoryBlockMin: 60,
        },
      ),
    ).toBeNull();
  });
});
