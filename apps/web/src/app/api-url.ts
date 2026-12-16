import { InjectionToken } from '@angular/core';

/**
 * Where the API is reached: a relative path, on the front's own origin (ADR-0018). nginx (demo) or
 * the `ng serve` proxy (dev, proxy.conf.json) passes `/api` on to the API, so the front and the API
 * share one origin. The browser still adds the `Origin` header the API checks on every request
 * that changes something (ADR-0009).
 */
export const API_URL = new InjectionToken<string>('ApiUrl', {
  factory: () => '/api',
});
