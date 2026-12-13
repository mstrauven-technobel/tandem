import { describe, expect, it } from 'vitest';
import {
  CompetencyRequestSchema,
  CourseMaterialListFilterSchema,
  CourseMaterialRequestSchema,
  CourseMaterialSearchResultSchema,
  CourseMaterialSearchQuerySchema,
  MAX_SEARCH_RESULTS,
} from './course-material-queries.js';

describe('CourseMaterialSearchQuerySchema', () => {
  it('needs a query and a training, and returns five sections by default', () => {
    expect(
      CourseMaterialSearchQuerySchema.parse({ query: ' boucle while ', trainingCode: 'DEV' }),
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
    expect(CourseMaterialSearchQuerySchema.safeParse(search).success).toBe(false);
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

describe('CourseMaterialRequestSchema', () => {
  it('takes a material id, never a path or a free text', () => {
    expect(CourseMaterialRequestSchema.parse({ materialId: 'dev-loops' })).toEqual({
      materialId: 'dev-loops',
    });
    for (const materialId of ['../dev.db', 'Les boucles', '']) {
      expect(CourseMaterialRequestSchema.safeParse({ materialId }).success).toBe(false);
    }
  });
});

describe('CompetencyRequestSchema', () => {
  it('needs a training, and takes up to 50 competency codes', () => {
    expect(CompetencyRequestSchema.parse({ trainingCode: 'DEV' })).toEqual({ trainingCode: 'DEV' });
    expect(CompetencyRequestSchema.safeParse({ codes: ['DEV-LOOPS'] }).success).toBe(false);
    expect(
      CompetencyRequestSchema.safeParse({
        trainingCode: 'DEV',
        codes: Array.from({ length: 51 }, (_, index) => `DEV-C${index}`),
      }).success,
    ).toBe(false);
  });
});

describe('CourseMaterialSearchResultSchema', () => {
  const found = {
    materialId: 'dev-loops',
    version: 2,
    sectionId: 'concept-while-loop',
    content: 'La boucle while répète un bloc.',
  };

  it('takes the found sections, possibly none', () => {
    expect(CourseMaterialSearchResultSchema.parse({ sections: [found] })).toEqual({
      sections: [found],
    });
    expect(CourseMaterialSearchResultSchema.parse({ sections: [] })).toEqual({ sections: [] });
  });

  it.each([
    [
      'more sections than a search returns',
      { sections: Array(MAX_SEARCH_RESULTS + 1).fill(found) },
    ],
    ['a version zero', { sections: [{ ...found, version: 0 }] }],
    ['an unknown field', { sections: [{ ...found, score: 0.9 }] }],
  ])('refuses %s', (_case, result) => {
    expect(CourseMaterialSearchResultSchema.safeParse(result).success).toBe(false);
  });
});
