import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './api-error-message';
import { remainingErrorMessage } from './remaining-error-message';

const apiError = (status: number, errorCode?: string) =>
  new HttpErrorResponse({ status, error: errorCode ? { statusCode: status, errorCode } : null });

describe('apiErrorMessage', () => {
  it('writes the message of each closed code of the API', () => {
    expect(apiErrorMessage(apiError(429, 'GENERATION_IN_PROGRESS'))).toContain('déjà en cours');
    expect(apiErrorMessage(apiError(422, 'LLM_REFUSED'))).toContain('refusé');
    expect(apiErrorMessage(apiError(503, 'LLM_UNAVAILABLE'))).toContain('indisponible');
  });

  it('tells an API that does not answer from an expired session', () => {
    expect(apiErrorMessage(apiError(0))).toContain('L’API ne répond pas');
    expect(apiErrorMessage(apiError(401))).toContain('session a expiré');
  });

  it('never shows an unknown code nor the raw answer', () => {
    expect(apiErrorMessage(apiError(500, 'SOMETHING_NEW'))).toBe(
      'Une erreur inattendue est survenue. Réessayez.',
    );
  });
});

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
