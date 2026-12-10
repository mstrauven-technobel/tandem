import { inject } from '@angular/core';
import type { HttpInterceptorFn } from '@angular/common/http';
import { API_URL } from './api-url';

/**
 * Sends the session cookie to the API, and to the API only: another port is another origin for
 * the browser, which drops cookies on cross-origin calls unless asked.
 */
export const credentialsInterceptor: HttpInterceptorFn = (request, next) => {
  const apiUrl = inject(API_URL);
  return next(
    request.url.startsWith(`${apiUrl}/`) ? request.clone({ withCredentials: true }) : request,
  );
};
