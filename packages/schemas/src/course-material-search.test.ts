import { describe, expect, it } from 'vitest';
import {
  CourseMaterialListFilterSchema,
  CourseMaterialSearchSchema,
  MAX_SEARCH_RESULTS,
} from './course-material-search.js';

describe('CourseMaterialSearchSchema', () => {
  it('needs a query and a training, and returns five sections by default', () => {
    expect(
      CourseMaterialSearchSchema.parse({ query: ' boucle while ', trainingCode: 'DEV' }),
    ).toEqual({ query: 'boucle while', trainingCode: 'DEV', limit: 5 });
  });

  it.each([
    ['no training', { query: 'boucle while' }],
    ['an unknown training', { query: 'boucle while', trainingCode: 'HR' }],
    ['a one-letter query', { query: 'b', trainingCode: 'DEV' }],
    ['a query too long', { query: 'b'.repeat(501), trainingCode: 'DEV' }],
    ['too many sections', { query: 'boucle', trainingCode: 'DEV', limit: MAX_SEARCH_RESULTS + 1 }],
    [
      'a competency code that is not one',
      { query: 'boucle', trainingCode: 'DEV', competencyCodes: ['loops'] },
    ],
    ['an unknown field', { query: 'boucle', trainingCode: 'DEV', owner: 'TECHNOBEL' }],
  ])('refuses %s', (_case, search) => {
    expect(CourseMaterialSearchSchema.safeParse(search).success).toBe(false);
  });
});

describe('CourseMaterialListFilterSchema', () => {
  it('takes an optional training and nothing else', () => {
    expect(CourseMaterialListFilterSchema.parse({})).toEqual({});
    expect(CourseMaterialListFilterSchema.parse({ trainingCode: 'NET' })).toEqual({
      trainingCode: 'NET',
    });
    expect(CourseMaterialListFilterSchema.safeParse({ confidentiality: 'PUBLIC' }).success).toBe(
      false,
    );
  });
});
