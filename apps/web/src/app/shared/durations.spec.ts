import { describe, expect, it } from 'vitest';
import { formatMinutes } from './durations';

describe('formatMinutes', () => {
  it('writes hours, hours and minutes, or minutes', () => {
    expect(formatMinutes(420)).toBe('7 h');
    expect(formatMinutes(390)).toBe('6 h 30');
    expect(formatMinutes(65)).toBe('1 h 05');
    expect(formatMinutes(45)).toBe('45 min');
  });

  it('is empty for a value that is not a duration', () => {
    expect(formatMinutes(0)).toBe('');
    expect(formatMinutes(12.5)).toBe('');
  });
});
