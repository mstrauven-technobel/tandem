/**
 * The closed list of ADR-0005: characters that change nothing on screen but can hide words from a
 * reader, or reorder what the reader sees.
 * - U+200B to U+200D: zero-width space, non-joiner, joiner (removing the joiner breaks composed
 *   emojis: accepted);
 * - U+2060: word joiner; U+FEFF: zero-width no-break space (also the byte order mark);
 * - U+202A to U+202E and U+2066 to U+2069: bidirectional controls, which can show a text in another
 *   order than the one the LLM reads;
 * - U+E0000 to U+E007F: tag characters ("ASCII smuggling"). Each one copies an ASCII character, never
 *   shown on screen but read by the LLM: a whole hidden instruction, not just a split word. Outside
 *   the basic plane, hence the `u` flag. Removing them breaks the flags of Scotland, England and
 *   Wales: accepted, as for composed emojis.
 * Added after the review of the import route (revision of 2026-12-07), which hid a phrase from
 * `findSuspiciousPhrases` with a control character:
 * - U+0000 to U+001F and U+007F to U+009F: control characters, except the tab, the line feed and
 *   the carriage return, which shape the text;
 * - U+FE00 to U+FE0F and U+E0100 to U+E01EF: variation selectors, which can carry hidden data. An
 *   emoji that loses U+FE0F is still shown, sometimes in black and white: accepted;
 * - U+2061 to U+2064: invisible mathematical operators;
 * - U+115F, U+1160, U+3164 and U+FFA0: Hangul fillers, blank on screen but counted as letters.
 * Then after the security review of this change, the other default ignorable characters, none
 * of them used in French:
 * - U+180B to U+180F: Mongolian variation selectors and vowel separator;
 * - U+206A to U+206F: deprecated format controls; U+1D173 to U+1D17A: musical format
 *   controls; U+1BCA0 to U+1BCA3: shorthand format controls;
 * - code points Unicode keeps for future invisible characters: U+2065, U+FFF0 to U+FFF8, and
 *   the rest of U+E0000 to U+E0FFF. A PDF can produce them through its font tables.
 * Together with the ranges above, U+2060 to U+206F and U+E0000 to U+E0FFF are whole blocks.
 * Kept on purpose: the soft hyphen, the direction marks (U+200E, U+200F, U+061C).
 * Closed on purpose: this text is stored and sent, and a broader class (every "format" character)
 * would also remove the soft hyphen or the Arabic letter mark. The list itself already costs other
 * languages something: U+200C is needed in Persian (accepted, the materials are in French).
 */
const INVISIBLE_CHARACTERS =
  // The control characters and the variation selectors are what this list is for: listed one by
  // one, on purpose, not by mistake as the two rules suppose.
  // eslint-disable-next-line no-control-regex, no-misleading-character-class
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u115F\u1160\u180B-\u180F\u200B-\u200D\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFF8\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0000}-\u{E0FFF}]/gu;

/**
 * Removes the invisible characters of the closed list. Called before Zod, the token count and the
 * fingerprint, so that what is validated, counted and hashed is exactly what reaches a prompt.
 */
export function removeInvisibleCharacters(text: string): string {
  return text.replace(INVISIBLE_CHARACTERS, '');
}

/**
 * The template nests about 6 levels (catalogue > card > guidedVersion > steps > step > text): 20
 * leaves room for the templates to come, and still stops a file built to exhaust the call stack.
 */
export const MAX_JSON_DEPTH = 20;

/**
 * Removes the invisible characters of every string of a parsed JSON value, at any depth up to
 * MAX_JSON_DEPTH. Keys are left as they are: the strict schemas refuse any unknown key, a hidden
 * character included. Called before Zod, like `removeInvisibleCharacters`.
 * @throws Error if the value is nested deeper than MAX_JSON_DEPTH.
 */
export function removeInvisibleCharactersDeep(value: unknown, depth = 0): unknown {
  if (depth > MAX_JSON_DEPTH) {
    throw new Error(`nested deeper than ${MAX_JSON_DEPTH} levels`);
  }
  if (typeof value === 'string') return removeInvisibleCharacters(value);
  if (Array.isArray(value)) {
    return value.map((item: unknown) => removeInvisibleCharactersDeep(item, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        removeInvisibleCharactersDeep(item, depth + 1),
      ]),
    );
  }
  return value;
}
