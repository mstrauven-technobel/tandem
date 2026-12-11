/** "7 h", "6 h 30", "45 min": a duration in minutes as a trainer reads it. */
export function formatMinutes(minutes: number): string {
  if (!Number.isInteger(minutes) || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
}
