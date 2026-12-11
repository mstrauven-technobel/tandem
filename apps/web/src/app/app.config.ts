import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, TitleStrategy } from '@angular/router';
import { routes } from './app.routes';
import { credentialsInterceptor } from './credentials.interceptor';
import { PageTitle } from './page-title';
import { provideDates } from './shared/dates';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideDates(),
    provideHttpClient(withInterceptors([credentialsInterceptor])),
    provideRouter(routes),
    { provide: TitleStrategy, useExisting: PageTitle },
  ],
};
