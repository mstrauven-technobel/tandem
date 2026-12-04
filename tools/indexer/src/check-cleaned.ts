// The indexing functions are also called by the API (n° 21) with an object it parsed itself: they
// check that the cleaning of ADR-0005 happened, rather than trust the caller. Refused, not cleaned
// here: a silent cleaning would index a content whose fingerprint the caller never computed.
import { removeInvisibleCharactersDeep } from '@tandem/untrusted-content';

/** @throws Error if a string of `value` still holds an invisible character of the closed list. */
export function checkNoInvisibleCharacters(value: unknown, where: string): void {
  if (JSON.stringify(removeInvisibleCharactersDeep(value)) !== JSON.stringify(value)) {
    throw new Error(
      `${where}: contains invisible characters, clean it first (removeInvisibleCharactersDeep before Zod, ADR-0005)`,
    );
  }
}
