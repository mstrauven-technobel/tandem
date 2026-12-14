import type { TrainerIdentity } from '@tandem/schemas';
import type { IdentityProvider } from '../identity-provider.js';

/** Always the same trainer, or no session at all: for the tests of the routes behind the guard. */
export class FakeIdentityProvider implements IdentityProvider {
  constructor(private readonly trainer?: TrainerIdentity) {}

  identify(): Promise<TrainerIdentity | null> {
    return Promise.resolve(this.trainer ?? null);
  }
}
