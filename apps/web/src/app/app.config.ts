import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { PageTitle } from './page-title';
import { provideDates } from './shared/dates';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideDates(),
    // No interceptor: the API shares the front's origin (`/api`, ADR-0018), where the browser
    // sends the session cookie by itself.
    provideHttpClient(),
    // A route parameter reaches its page as an input: `groupId` of `groups/:groupId`.
    provideRouter(routes, withComponentInputBinding()),
    { provide: TitleStrategy, useExisting: PageTitle },
  ],
};
