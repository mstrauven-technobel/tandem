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
