import { describe, expect, it } from 'vitest';
import {
  GenerationKindSchema,
  GenerationSourceSchema,
  RemainingErrorSchema,
  ReviewNoteSchema,
  ViolationLocationSchema,
} from './generation.js';

describe('GenerationKindSchema', () => {
  it('names a teaching method generation TEACHING_METHOD, not METHOD', () => {
    expect(GenerationKindSchema.safeParse('TEACHING_METHOD').success).toBe(true);
    expect(GenerationKindSchema.safeParse('METHOD').success).toBe(false);
  });

  it('has three kinds since exercises joined the teaching method (ADR-0006, 2026-12-09)', () => {
    expect(GenerationKindSchema.options).toEqual([
      'TEACHING_METHOD',
      'LESSON_PLAN',
      'COURSE_MATERIAL',
    ]);
  });
});

describe('ViolationLocationSchema', () => {
  it('accepts an empty location, for a rule about the whole generation', () => {
    expect(ViolationLocationSchema.safeParse({}).success).toBe(true);
  });

  it('accepts positions counted from 1', () => {
    expect(ViolationLocationSchema.safeParse({ day: 2, block: 1 }).success).toBe(true);
  });

  it('rejects a position of 0', () => {
    expect(ViolationLocationSchema.safeParse({ day: 0 }).error?.issues[0]?.path).toEqual(['day']);
  });

  it('rejects a decimal position, as an LLM may write for a day', () => {
    expect(ViolationLocationSchema.safeParse({ day: 1.5 }).error?.issues[0]?.path).toEqual(['day']);
  });

  it('rejects text as a position, so that no LLM text can be stored', () => {
    expect(ViolationLocationSchema.safeParse({ block: 'Les boucles' }).success).toBe(false);
  });

  it('rejects an unknown key', () => {
    expect(ViolationLocationSchema.safeParse({ title: 'Les boucles' }).success).toBe(false);
  });

  it('accepts the step of a teaching method', () => {
    expect(ViolationLocationSchema.safeParse({ step: 2 }).success).toBe(true);
  });
});

describe('GenerationSourceSchema', () => {
  it('accepts a section of a course material version and a page of a document', () => {
    expect(
      GenerationSourceSchema.safeParse({
        kind: 'MATERIAL',
        materialId: 'dev-loops',
        version: 2,
        sectionId: 'concept-while-loop',
      }).success,
    ).toBe(true);
    expect(
      GenerationSourceSchema.safeParse({ kind: 'DOCUMENT', documentId: 'doc-1', page: 4 }).success,
    ).toBe(true);
  });

  it('rejects a source of an unknown kind, or with the fields of the other kind', () => {
    expect(GenerationSourceSchema.safeParse({ kind: 'URL', url: 'https://x.test' }).success).toBe(
      false,
    );
    expect(
      GenerationSourceSchema.safeParse({ kind: 'DOCUMENT', materialId: 'dev-loops', page: 4 })
        .success,
    ).toBe(false);
  });
});

describe('RemainingErrorSchema', () => {
  it('accepts a closed rule and its location', () => {
    const error = { rule: 'DAY_TOO_LONG', location: { day: 1 } };

    expect(RemainingErrorSchema.safeParse(error).success).toBe(true);
  });

  it('rejects the message: it is sent to the LLM, never stored', () => {
    const error = { rule: 'DAY_TOO_LONG', location: { day: 1 }, message: 'Day 1 lasts 211 min.' };

    expect(RemainingErrorSchema.safeParse(error).success).toBe(false);
  });

  it('rejects an unknown rule', () => {
    const error = { rule: 'TOO_BORING', location: {} };

    expect(RemainingErrorSchema.safeParse(error).error?.issues[0]?.path).toEqual(['rule']);
  });
});

describe('ReviewNoteSchema', () => {
  const note = {
    criterion: 'UNSUPPORTED_CLAIM',
    location: 'Jour 1, bloc « Les boucles »',
    explanation: 'Aucun extrait ne dit que la boucle for est plus rapide.',
  };

  it('accepts a note with a closed criterion', () => {
    expect(ReviewNoteSchema.safeParse(note).success).toBe(true);
  });

  it('rejects an unknown criterion', () => {
    expect(ReviewNoteSchema.safeParse({ ...note, criterion: 'TOO_LONG' }).success).toBe(false);
  });

  it('rejects an explanation longer than the bound (LLM10)', () => {
    const explanation = 'a'.repeat(1001);

    expect(ReviewNoteSchema.safeParse({ ...note, explanation }).error?.issues[0]?.path).toEqual([
      'explanation',
    ]);
  });
});
