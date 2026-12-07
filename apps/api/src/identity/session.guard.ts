import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type AuthenticatedRequest, IS_PUBLIC } from './decorators.js';
import {
  IDENTITY_PROVIDER,
  type IdentityProvider,
  type IdentityRequest,
} from './identity-provider.js';

/**
 * Closed by default: every route needs a session, unless it is marked `@Public()`. A route added
 * later is protected without anyone thinking of it (ADR-0009).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(IDENTITY_PROVIDER) private readonly identityProvider: IdentityProvider,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest & Partial<IdentityRequest>>();
    const trainer = await this.identityProvider.identify({
      headers: request.headers ?? {},
      // Set by cookie-parser; only the cookies whose signature is valid are there.
      signedCookies: request.signedCookies ?? {},
    });
    if (!trainer) throw new UnauthorizedException();
    request.trainer = trainer;
    return true;
  }
}
