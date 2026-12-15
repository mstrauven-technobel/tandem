import { DATE_PIPE_DEFAULT_OPTIONS, formatDate, registerLocaleData } from '@angular/common';
import localeFrBe from '@angular/common/locales/fr-BE';
import { LOCALE_ID, type Provider } from '@angular/core';

const DAY_FORMAT = 'dd/MM/yyyy';

/**
 * How the whole app shows dates: in French (Belgium), as `26/03/2027`. The API sends days as
 * `2027-03-26`; the date pipe reads such a day as local midnight and shows it in local time, so the
 * day never shifts (forcing UTC would show the day before, east of Greenwich). Templates only write
 * `{{ day | date }}`. Used by app.config and by the tests.
 */
export function provideDates(): Provider[] {
  registerLocaleData(localeFrBe);
  return [
    { provide: LOCALE_ID, useValue: 'fr-BE' },
    { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { dateFormat: DAY_FORMAT } },
  ];
}

/** A day as the date pipe shows it, for a text built in code: `26/03/2027`. */
export function formatDay(day: string, locale: string): string {
  return formatDate(day, DAY_FORMAT, locale);
}

/**
 * The day `months` later, as `YYYY-MM-DD` like the API: `2027-03-26` + 3 is `2027-06-26`. A day
 * the month does not have becomes its last day (`2027-03-31` + 3 is `2027-06-30`), as people
 * count months. In UTC: the computation never depends on the time zone. Empty until a day is given.
 */
export function addMonths(isoDay: string, months: number): string {
  const [year, month, day] = isoDay.split('-').map(Number);
  if (!year || !month || !day) return '';
  // Day 0 of the next month is the last day of the target month.
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10);
}
