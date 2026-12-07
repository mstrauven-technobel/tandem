import type { TrainersService } from '../trainers/trainers.service.js';
import type { IdentityProvider, IdentityRequest, TrainerIdentity } from './identity-provider.js';
import { SESSION_COOKIE, sessionTrainerId } from './session-cookie.js';

/**
 * V1 adapter: the trainer of the signed session cookie, read again from the database on every
 * request, so that a removed trainer loses their session at once.
 */
export class SimulatedIdentityProvider implements IdentityProvider {
  constructor(
    private readonly trainers: Pick<TrainersService, 'findById'>,
    /** `Date.now` in the API; the tests pass a fixed clock. */
    private readonly now: () => number,
  ) {}

  async identify(request: IdentityRequest): Promise<TrainerIdentity | undefined> {
    const trainerId = sessionTrainerId(request.signedCookies[SESSION_COOKIE], this.now());
    if (trainerId === undefined) return undefined;
    const trainer = await this.trainers.findById(trainerId);
    return trainer && { trainerId: trainer.id, displayName: trainer.displayName };
  }
}
