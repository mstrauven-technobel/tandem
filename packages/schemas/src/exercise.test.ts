import { describe, expect, it } from 'vitest';
import { ExerciseProposalSchema, ExerciseSchema } from './exercise.js';

const base = {
  statement: 'Affiche les nombres de 1 à 5.',
  solution: 'for (let i = 1; i <= 5; i++) console.log(i);',
};

describe('ExerciseProposalSchema', () => {
  it('accepts an exercise for a level of the framework', () => {
    expect(ExerciseProposalSchema.safeParse({ ...base, targetLevel: 0 }).success).toBe(true);
  });

  it('accepts a bonus exercise', () => {
    expect(ExerciseProposalSchema.safeParse({ ...base, bonus: true }).success).toBe(true);
  });

  it.each([-1, 4, 1.5])('rejects level %s, outside the framework', (targetLevel) => {
    expect(ExerciseProposalSchema.safeParse({ ...base, targetLevel }).success).toBe(false);
  });

  it('rejects an exercise with both a level and a bonus', () => {
    expect(ExerciseProposalSchema.safeParse({ ...base, targetLevel: 3, bonus: true }).success).toBe(
      false,
    );
  });

  it('rejects an exercise with neither a level nor a bonus', () => {
    expect(ExerciseProposalSchema.safeParse(base).success).toBe(false);
  });

  it('rejects bonus: false, which says nothing', () => {
    expect(ExerciseProposalSchema.safeParse({ ...base, bonus: false }).success).toBe(false);
  });

  it('rejects a competency: the exercises are on the notion of the card', () => {
    expect(
      ExerciseProposalSchema.safeParse({ ...base, targetLevel: 1, competencyCode: 'DEV-LOOPS' })
        .success,
    ).toBe(false);
  });

  it('rejects a solution status written by the LLM: the code sets it', () => {
    expect(
      ExerciseProposalSchema.safeParse({ ...base, targetLevel: 1, solutionStatus: 'VERIFIED' })
        .success,
    ).toBe(false);
  });
});

describe('diagrams of an exercise (ADR-0016)', () => {
  it('accepts a diagram to read and an expected diagram, both optional', () => {
    expect(
      ExerciseProposalSchema.safeParse({
        ...base,
        targetLevel: 1,
        statementDiagram: 'flowchart TD\n  a --> b',
        solutionDiagram: 'flowchart TD\n  a --> c',
      }).success,
    ).toBe(true);
  });

  it('reads back a stored exercise with a diagram', () => {
    expect(
      ExerciseSchema.safeParse({
        ...base,
        bonus: true,
        solutionDiagram: 'classDiagram',
        solutionStatus: 'TO_VERIFY',
      }).success,
    ).toBe(true);
  });
});

describe('ExerciseSchema', () => {
  it('stores an exercise with the status of its solution', () => {
    expect(
      ExerciseSchema.safeParse({ ...base, targetLevel: 2, solutionStatus: 'TO_VERIFY' }).success,
    ).toBe(true);
    expect(
      ExerciseSchema.safeParse({ ...base, bonus: true, solutionStatus: 'VERIFIED' }).success,
    ).toBe(true);
  });

  it('reads back an exercise stored with the competency of the former request', () => {
    expect(
      ExerciseSchema.safeParse({
        ...base,
        competencyCode: 'DEV-LOOPS',
        targetLevel: 2,
        solutionStatus: 'TO_VERIFY',
      }).success,
    ).toBe(true);
  });

  it('rejects a stored exercise without a solution status', () => {
    expect(ExerciseSchema.safeParse({ ...base, targetLevel: 2 }).success).toBe(false);
  });
});
