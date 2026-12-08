import type { RagEvaluationCase } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import {
  COURSE_MATERIALS_DIR,
  loadCourseMaterials,
  loadRagEvaluationSet,
  RAG_EVALUATION_FILE,
} from './load-data.js';
import { rankOf, scoreRanks, toSearches } from './rag-evaluation.js';

const offByOne: RagEvaluationCase = {
  question: 'Pourquoi un tour de trop ?',
  expectedMaterialId: 'dev-loops',
  expectedSection: 'pitfall-off-by-one',
};

/** A search result: only the material and the section matter to the rank. */
const result = (materialId: string, sectionId: string) => ({ materialId, sectionId });

describe('rankOf', () => {
  it('gives the rank, from 1, of the expected section', () => {
    const results = [
      result('dev-loops', 'concept-for-loop'),
      result('dev-loops', 'pitfall-off-by-one'),
    ];

    expect(rankOf(results, offByOne)).toBe(2);
  });

  it('gives null when the section is not in the results', () => {
    expect(rankOf([result('dev-loops', 'concept-for-loop')], offByOne)).toBeNull();
  });

  it('does not take the same section id in another material for the expected one', () => {
    expect(rankOf([result('net-vlan', 'pitfall-off-by-one')], offByOne)).toBeNull();
  });
});

describe('scoreRanks', () => {
  it('computes hit@1, hit@3, hit@5 and the mean reciprocal rank', () => {
    // Ranks 1, 2, 4 and absent: 1/4 at rank 1, 2/4 within 3, 3/4 within 5.
    const score = scoreRanks([1, 2, 4, null]);

    expect(score.caseCount).toBe(4);
    expect(score.hitRate).toEqual({ 1: 0.25, 3: 0.5, 5: 0.75 });
    // (1 + 1/2 + 1/4 + 0) / 4
    expect(score.meanReciprocalRank).toBeCloseTo(0.4375);
  });

  it('refuses to score an empty set rather than dividing by zero', () => {
    expect(() => scoreRanks([])).toThrow(/No rank/);
  });
});

describe('toSearches', () => {
  const materials = loadCourseMaterials(COURSE_MATERIALS_DIR);

  it('filters each question by the training of its expected material', () => {
    const vlan = { ...offByOne, expectedMaterialId: 'net-vlan', expectedSection: 'concept-trunk' };

    expect(toSearches([offByOne, vlan], materials).map(({ trainingCode }) => trainingCode)).toEqual(
      ['DEV', 'NET'],
    );
  });

  it('refuses a set that names an unknown material or section, and lists every mistake', () => {
    const unknownSection = { ...offByOne, expectedSection: 'pitfall-unknown' };
    const unknownMaterial = { ...offByOne, question: 'Autre ?', expectedMaterialId: 'dev-unknown' };

    expect(() => toSearches([unknownSection, unknownMaterial], materials)).toThrow(
      /pitfall-unknown in dev-loops\n.*in dev-unknown/,
    );
  });
});

describe('data/rag-evaluation.json', () => {
  it('is valid and names only sections of data/', () => {
    const cases = loadRagEvaluationSet(RAG_EVALUATION_FILE);

    expect(cases.length).toBeGreaterThanOrEqual(15);
    expect(toSearches(cases, loadCourseMaterials(COURSE_MATERIALS_DIR))).toHaveLength(cases.length);
  });
});
