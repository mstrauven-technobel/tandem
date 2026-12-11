import { describe, expect, it } from 'vitest';
import { remainingErrorMessage } from './remaining-error-message';

describe('remainingErrorMessage', () => {
  it('writes the rule and its position, from codes and numbers only', () => {
    expect(
      remainingErrorMessage({ rule: 'SECTION_SOURCE_MISSING', location: { section: 2 } }),
    ).toBe('Aucune source n’est citée (section 2).');
    expect(remainingErrorMessage({ rule: 'TOTAL_DURATION_MISMATCH', location: {} })).toBe(
      'La somme des étapes ne correspond pas à la durée de la séance.',
    );
  });

  it('still says something for a rule the front has no sentence for', () => {
    expect(remainingErrorMessage({ rule: 'BREAK_MISSING', location: { day: 1, block: 3 } })).toBe(
      'Règle BREAK_MISSING non respectée (jour 1, bloc 3).',
    );
  });
});
