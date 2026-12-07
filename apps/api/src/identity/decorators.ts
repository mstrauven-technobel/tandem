import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { TrainerIdentity } from './identity-provider.js';

export const IS_PUBLIC = 'tandem:public';

/** Opens a route without a session. The origin guard still applies (ADR-0009). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** The request once the session guard let it through. */
export interface AuthenticatedRequest {
  trainer?: TrainerIdentity;
}

/**
 * The current trainer, set by the session guard: the only source of a trainer id for the access
 * rules (A01), never the body, the URL or a header.
 */
export const CurrentTrainer = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TrainerIdentity => {
    const { trainer } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    // Only on a route the session guard checked: a public route has no trainer.
    if (!trainer) throw new Error('@CurrentTrainer() used on a route without a session');
    return trainer;
  },
);
