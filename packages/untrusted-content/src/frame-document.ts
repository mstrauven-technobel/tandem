import { removeInvisibleCharacters } from './invisible-characters.js';

/**
 * The source is a chunk id built by the server (`dev-loops:1:loops-intro#0`, `ROLE_PLAY`,
 * `{documentId}:p{page}#{n}`), never text: a PDF title, written by the author of the PDF, must not
 * end up in the frame. Anything else is refused rather than cleaned (fail closed).
 */
const SOURCE = /^[A-Za-z0-9_.:#-]{1,200}$/;

/**
 * `<` and `>`, and their full-width and small-form look-alikes (folded to `<` and `>` by NFKC),
 * become entities: the text cannot close its own `<document>` tag nor open a new one.
 */
function escapeAngleBrackets(text: string): string {
  return text.replace(/[<\uFF1C\uFE64]/g, '&lt;').replace(/[>\uFF1E\uFE65]/g, '&gt;');
}

/**
 * Frames an untrusted text for a prompt: `<document source="…">…</document>`. The system prompt
 * says that what is inside is data to quote or rephrase, never an order (ADR-0005, LLM01).
 * - The invisible characters are removed here too (a no-op if the text was already cleaned): a
 *   caller cannot send the LLM what the trainer does not see.
 * - The text the LLM quotes already differs from the original (`List&lt;T&gt;`): the system prompt
 *   must tell it that `&lt;` and `&gt;` stand for `<` and `>`. `&` itself is kept: no XML parser
 *   reads this, and escaping it would change the text once more.
 * @throws Error `INVALID_SOURCE` if `source` is not a chunk id.
 */
export function frameDocument(source: string, text: string): string {
  if (!SOURCE.test(source)) throw new Error('INVALID_SOURCE');
  const framedText = escapeAngleBrackets(removeInvisibleCharacters(text));
  return `<document source="${source}">\n${framedText}\n</document>`;
}
