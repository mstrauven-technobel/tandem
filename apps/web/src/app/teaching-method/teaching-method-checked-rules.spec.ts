import type { GeneratedTeachingMethod } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import {
  EXERCISE_RULES,
  TEACHING_METHOD_RULES,
  teachingMethodRules,
} from './teaching-method-checked-rules';

describe('teachingMethodRules', () => {
  it('leaves the exercise rules out of a card asked without exercises', () => {
    const card = { exercises: undefined } as GeneratedTeachingMethod;
    expect(teachingMethodRules(card)).toEqual(TEACHING_METHOD_RULES);
  });

  it('adds the exercise rules to a card asked with exercises', () => {
    const card = { exercises: [] } as unknown as GeneratedTeachingMethod;
    expect(teachingMethodRules(card)).toEqual([...TEACHING_METHOD_RULES, ...EXERCISE_RULES]);
  });
});
