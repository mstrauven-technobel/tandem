import { HttpErrorResponse } from '@angular/common/http';
import { QUOTA_WINDOW_MS } from '@tandem/schemas/limits';
import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './api-error-message';

const apiError = (status: number, errorCode?: string) =>
  new HttpErrorResponse({ status, error: errorCode ? { statusCode: status, errorCode } : null });

describe('apiErrorMessage', () => {
  it('writes the message of each closed code of the API', () => {
    expect(apiErrorMessage(apiError(429, 'GENERATION_IN_PROGRESS'))).toContain('déjà en cours');
    expect(apiErrorMessage(apiError(429, 'GENERATION_QUOTA_REACHED'))).toContain('en une heure');
    expect(apiErrorMessage(apiError(422, 'LLM_REFUSED'))).toContain('refusé');
    expect(apiErrorMessage(apiError(503, 'LLM_UNAVAILABLE'))).toContain('indisponible');
  });

  it('keeps « en une heure » true to the window of the quota', () => {
    expect(QUOTA_WINDOW_MS).toBe(60 * 60 * 1000);
  });

  it('gives the limits of a PDF as the API checks them', () => {
    expect(apiErrorMessage(apiError(413, 'FILE_TOO_LARGE'))).toBe('Ce PDF dépasse 20 Mo.');
    expect(apiErrorMessage(apiError(422, 'TOO_MANY_PAGES'))).toBe(
      'Ce PDF dépasse 200 pages : découpez-le.',
    );
  });

  it('gives the latest end of a session as the API checks it', () => {
    expect(apiErrorMessage(apiError(422, 'END_DATE_OUT_OF_RANGE'))).toBe(
      'La fin de session doit tomber entre aujourd’hui et dans 18 mois.',
    );
  });

  it('says what a page could not find when the API answers 404', () => {
    const notFound = 'Ce groupe est introuvable.';
    expect(apiErrorMessage(apiError(404), notFound)).toBe(notFound);
    expect(apiErrorMessage(apiError(404, 'GROUP_NOT_FOUND'), notFound)).toBe(notFound);
    expect(apiErrorMessage(apiError(404))).toContain('inattendue');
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
