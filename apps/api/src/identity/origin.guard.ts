import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/app-config.js';

/** Methods that only read: a forged request cannot change anything with them. */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Refuses a request that changes something unless it comes from the front (CSRF, ADR-0009).
 * `SameSite=Strict` is not enough: another app on localhost is the same site for a browser, and an
 * HTML form or a file upload reaches the API without any CORS check. A browser always sends
 * `Origin` on these methods, and a page cannot forge it.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly webOrigin: string;

  constructor(@Inject(ConfigService) config: ConfigService<AppConfig, true>) {
    this.webOrigin = config.get('WEB_ORIGIN', { infer: true });
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ method: string; headers: Record<string, string | undefined> }>();
    if (SAFE_METHODS.has(request.method)) return true;
    if (request.headers.origin !== this.webOrigin) throw new ForbiddenException();
    return true;
  }
}
