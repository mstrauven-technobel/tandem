import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/** The names under which the API is reached in V1: it only listens on 127.0.0.1 (main.ts). */
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * The host name of a `Host` header, without its port: `[::1]:3000` → `[::1]`, `localhost:3000` →
 * `localhost`. The port is left out on purpose: DNS rebinding changes the name, never the port.
 */
export function hostnameOf(host: string): string {
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
  return (name ?? '').toLowerCase();
}

/**
 * Refuses a request sent to the API under a name that is not local (DNS rebinding, ADR-0009,
 * revision of 2026-12-08). A page from `evil.example` that makes its own name resolve to 127.0.0.1
 * is same-origin for the browser, so CORS does not stop it; its requests still carry
 * `Host: evil.example`. Applies to every method and to `@Public()` routes.
 */
@Injectable()
export class HostGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { host } = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>().headers;
    if (host === undefined || !LOCAL_HOSTNAMES.has(hostnameOf(host))) {
      throw new ForbiddenException();
    }
    return true;
  }
}
