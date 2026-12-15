import { describe, expect, it } from 'vitest';
import { addMonths, isSessionEndDateAllowed, MAX_SESSION_MONTHS } from './days.js';

describe('addMonths', () => {
  it('adds months to a day of the API', () => {
    expect(addMonths('2027-03-26', 3)).toBe('2027-06-26');
    expect(addMonths('2027-11-15', 3)).toBe('2028-02-15');
  });

  it('keeps the last day of the month when the day does not exist', () => {
    expect(addMonths('2027-03-31', 3)).toBe('2027-06-30');
    expect(addMonths('2027-11-30', 3)).toBe('2028-02-29');
  });

  it('is empty until a day is given', () => {
    expect(addMonths('', 3)).toBe('');
  });
});

describe('isSessionEndDateAllowed', () => {
  const today = '2026-12-15';
  const lastAllowed = addMonths(today, MAX_SESSION_MONTHS);

  it('accepts a session that ends from today to MAX_SESSION_MONTHS later', () => {
    for (const endDate of [today, '2027-06-30', lastAllowed]) {
      expect(isSessionEndDateAllowed(endDate, today)).toBe(true);
    }
  });

  it('rejects a session already over: its group would be purged at once', () => {
    expect(isSessionEndDateAllowed('2026-12-14', today)).toBe(false);
  });

  it('rejects a session that ends after MAX_SESSION_MONTHS: its profile would never be purged', () => {
    expect(lastAllowed).toBe('2028-06-15');
    expect(isSessionEndDateAllowed('2028-06-16', today)).toBe(false);
  });
});
