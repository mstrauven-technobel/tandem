import { DatePipe } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { addMonths, formatDay, provideDates } from './dates';

describe('provideDates', () => {
  it('shows a day of the API as day/month/year, without shifting it', () => {
    TestBed.configureTestingModule({ providers: [provideDates(), DatePipe] });

    expect(TestBed.inject(DatePipe).transform('2027-03-26')).toBe('26/03/2027');
  });
});

describe('formatDay', () => {
  it('writes a day of the API as the date pipe shows it', () => {
    TestBed.configureTestingModule({ providers: [provideDates(), DatePipe] });

    expect(formatDay('2027-03-26', 'fr-BE')).toBe(TestBed.inject(DatePipe).transform('2027-03-26'));
  });
});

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
