import { describe, expect, it } from 'vitest';
import { RagEvaluationSetSchema, type RagEvaluationCase } from './rag-evaluation.js';

const validCase = (
  question = 'Pourquoi ma boucle fait-elle un tour de trop ?',
): RagEvaluationCase => ({
  question,
  expectedMaterialId: 'dev-loops',
  expectedSection: 'pitfall-off-by-one',
});

describe('RagEvaluationSetSchema', () => {
  it('accepts a set of cases', () => {
    expect(RagEvaluationSetSchema.safeParse([validCase()]).success).toBe(true);
  });

  it('refuses an empty set', () => {
    expect(RagEvaluationSetSchema.safeParse([]).success).toBe(false);
  });

  it('refuses the same question twice', () => {
    expect(RagEvaluationSetSchema.safeParse([validCase(), validCase()]).success).toBe(false);
  });

  it('refuses a misspelt key and a section id that is not a slug', () => {
    expect(
      RagEvaluationSetSchema.safeParse([{ ...validCase(), expectedSectionId: 'x' }]).success,
    ).toBe(false);
    expect(
      RagEvaluationSetSchema.safeParse([{ ...validCase(), expectedSection: 'Off By One' }]).success,
    ).toBe(false);
  });
});
