import { describe, expect, it } from 'vitest';
import { isForeignKeyViolation, isRecordNotFound } from './prisma-errors.js';

describe('Prisma error codes', () => {
  it('recognizes a record not found by its code only', () => {
    expect(isRecordNotFound({ code: 'P2025' })).toBe(true);
    expect(isRecordNotFound({ code: 'P2003' })).toBe(false);
  });

  it('recognizes a foreign key violation by its code only', () => {
    expect(isForeignKeyViolation({ code: 'P2003' })).toBe(true);
    expect(isForeignKeyViolation({ code: 'P2025' })).toBe(false);
  });

  it('answers false for anything that is not a Prisma error', () => {
    for (const error of [null, undefined, 'P2025', new Error('P2025'), {}]) {
      expect(isRecordNotFound(error)).toBe(false);
      expect(isForeignKeyViolation(error)).toBe(false);
    }
  });
});
