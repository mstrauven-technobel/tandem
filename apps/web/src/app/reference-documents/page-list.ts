/** Page numbers as the trainer reads them: `[3, 7]` → `p. 3, 7`; none → an empty string. */
export function pageList(pages: readonly number[]): string {
  return pages.length === 0 ? '' : `p. ${pages.join(', ')}`;
}
