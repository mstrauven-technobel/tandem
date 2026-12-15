// Days as the API sends them (`YYYY-MM-DD`), shared by the API and the web form, in a file without
// Zod: the front imports it (`@tandem/schemas/days`) without bundling the whole Zod library.

/**
 * The latest end of a session, in months from the day the group is created. Without a bound, a date
 * years away would keep the profile for years: the purge (end of session + 3 months) would never
 * come. 18 months covers a long Technobel training.
 */
export const MAX_SESSION_MONTHS = 18;

/**
 * The day `months` later: `2027-03-26` + 3 is `2027-06-26`. A day the month does not have becomes
 * its last day (`2027-03-31` + 3 is `2027-06-30`), as people count months. In UTC: the computation
 * never depends on the time zone. Empty until a day is given.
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

/**
 * Whether a new group's session can end on this day: from `today` to MAX_SESSION_MONTHS later. A
 * past day would have the group purged at once. `YYYY-MM-DD` days compare as text.
 */
export function isSessionEndDateAllowed(endDate: string, today: string): boolean {
  return endDate >= today && endDate <= addMonths(today, MAX_SESSION_MONTHS);
}
