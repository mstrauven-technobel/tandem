import { DatePipe } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { formatDay, provideDates } from './dates';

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
