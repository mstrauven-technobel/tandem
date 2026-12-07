import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import type { AppConfig } from './config/app-config.js';

/** What the application needs around its modules: shared by main.ts and the tests. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);
  // Security headers (OWASP A05): no sniffing, no framing, a strict content security policy.
  app.use(helmet());
  // Only the front may call the API from a browser.
  app.enableCors({ origin: config.get('WEB_ORIGIN', { infer: true }) });
  app.enableShutdownHooks();
}
