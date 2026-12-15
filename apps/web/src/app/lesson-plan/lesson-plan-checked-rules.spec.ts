import type { LessonPlanSettings } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { lessonPlanRules } from './lesson-plan-checked-rules';

const settings: LessonPlanSettings = {
  dayCount: 2,
  theoryDurationMin: 150,
  dayLengthMin: 420,
  maxTheoryBlockMin: 45,
  breakEveryMin: 90,
  imposedActivities: [],
};

describe('lessonPlanRules', () => {
  it('writes the values of the settings into the rules', () => {
    const labels = lessonPlanRules(settings).map(({ label }) => label);
    expect(labels).toContain('2 jour(s), numérotés dans l’ordre');
    expect(labels).toContain('Des blocs de théorie de 45 min au plus');
  });

  it('says when no activity is imposed', () => {
    const labels = lessonPlanRules(settings).map(({ label }) => label);
    expect(labels).toContain('Aucune activité imposée');
  });
});
