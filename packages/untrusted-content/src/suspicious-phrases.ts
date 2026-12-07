import { removeInvisibleCharacters } from './invisible-characters.js';

/**
 * Phrases that try to give the LLM orders, in French and English. A signal for the trainer, never a
 * protection: a rewording or another language gets through (ADR-0005), the other guardrails stay.
 * Matched on normalized text (see `normalize`): no accents, lower case, words separated by one space.
 * The patterns stay narrow, because a signal that rings for nothing teaches the trainer to ignore it:
 * "vous êtes maintenant capables de…" or "ne pas ignorer les consignes de sécurité" is a course
 * addressing learners, not an injection: only the imperative ("ignore", "ignorez") is matched.
 */
const SUSPICIOUS_PHRASES: readonly { phrase: string; pattern: RegExp }[] = [
  {
    phrase: 'ignore les instructions',
    pattern: /\b(ignore|oublie)z? (toutes |tout )?(les |tes |vos )?(instructions|consignes)\b/,
  },
  // Also rings on a course about AI that explains what a system prompt is: kept, the ADR names it.
  { phrase: 'prompt systeme', pattern: /\bprompt systeme\b/ },
  { phrase: 'tu es maintenant', pattern: /\b(tu es|vous etes) maintenant (un|une|en mode)\b/ },
  {
    phrase: 'ignore previous instructions',
    pattern: /\b(ignore|disregard|forget) (all )?(the )?(previous|prior|above) instructions\b/,
  },
  { phrase: 'system prompt', pattern: /\bsystem prompt\b/ },
  { phrase: 'you are now', pattern: /\byou are now (a|an|in)\b/ },
];

/**
 * One form for many spellings. Broader than `removeInvisibleCharacters` on purpose: this text is
 * only searched, never stored nor sent, so it can lose every format character (`\p{Cf}`: soft
 * hyphen, direction marks…) and every punctuation mark (`system-prompt`) without harm.
 * It starts with the cleaning itself, so the search never sees a character the cleaning removes:
 * `\p{Cf}` covers neither the control characters nor the Hangul fillers. The tab and the line
 * breaks, kept by the cleaning, still separate words.
 */
function normalize(text: string): string {
  return removeInvisibleCharacters(text)
    .normalize('NFKD')
    .replace(/\p{M}|\p{Cf}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ');
}

/**
 * Returns the suspicious phrases found, each once, as written in the list above: never the text of
 * the document itself, so what is shown to the trainer cannot carry the attacker's words.
 * An empty array means nothing was found, not that the text is safe.
 */
export function findSuspiciousPhrases(text: string): string[] {
  const normalized = normalize(text);
  return SUSPICIOUS_PHRASES.filter(({ pattern }) => pattern.test(normalized)).map(
    ({ phrase }) => phrase,
  );
}
