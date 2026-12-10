import { InjectionToken } from '@angular/core';

/**
 * Where the API listens. Called directly, with CORS and the session cookie (ADR-0009): the browser
 * adds the `Origin` header the API checks on every request that changes something.
 */
export const API_URL = new InjectionToken<string>('ApiUrl', {
  factory: () => 'http://localhost:3000',
});
