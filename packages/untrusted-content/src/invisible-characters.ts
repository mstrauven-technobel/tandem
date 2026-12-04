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
 * Closed on purpose: this text is stored and sent, and a broader class (every "format" character)
 * would also remove the soft hyphen or the Arabic letter mark. The list itself already costs other
 * languages something: U+200C is needed in Persian (accepted, the materials are in French).
 */
const INVISIBLE_CHARACTERS =
  /[\u200B-\u200D\u2060\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/gu;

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
