import { describe, expect, it } from 'vitest';
import type { TrainerIdentity } from './identity-provider.js';
import { newSessionCookie, SESSION_COOKIE } from './session-cookie.js';
import { SimulatedIdentityProvider } from './simulated-identity-provider.js';

const ALICE: TrainerIdentity = {
  trainerId: '0b6c3c1e-8f2a-4d7e-9a51-2f4d6b8c1a3e',
  displayName: 'Alice Martin',
};
const NOW = Date.UTC(2026, 11, 7, 9, 0);

/** The trainers that exist, as the trainers module would find them. */
const trainersWith = (...known: TrainerIdentity[]) => ({
  findById: (trainerId: string) => {
    const trainer = known.find((candidate) => candidate.trainerId === trainerId);
    return Promise.resolve(trainer && { id: trainer.trainerId, displayName: trainer.displayName });
  },
});

const requestWith = (cookie: unknown) => ({
  headers: {},
  signedCookies: { [SESSION_COOKIE]: cookie },
});

describe('SimulatedIdentityProvider', () => {
  it('identifies the trainer of a valid session', async () => {
    const provider = new SimulatedIdentityProvider(trainersWith(ALICE), () => NOW + 1000);

    await expect(
      provider.identify(requestWith(newSessionCookie(ALICE.trainerId, NOW))),
    ).resolves.toEqual(ALICE);
  });

  it('identifies nobody once the session has expired', async () => {
    const provider = new SimulatedIdentityProvider(trainersWith(ALICE), () => NOW + 9 * 3600_000);

    await expect(
      provider.identify(requestWith(newSessionCookie(ALICE.trainerId, NOW))),
    ).resolves.toBeUndefined();
  });

  it('identifies nobody when the trainer no longer exists', async () => {
    const provider = new SimulatedIdentityProvider(trainersWith(), () => NOW);

    await expect(
      provider.identify(requestWith(newSessionCookie(ALICE.trainerId, NOW))),
    ).resolves.toBeUndefined();
  });

  it('identifies nobody without a session cookie', async () => {
    const provider = new SimulatedIdentityProvider(trainersWith(ALICE), () => NOW);

    await expect(provider.identify({ headers: {}, signedCookies: {} })).resolves.toBeUndefined();
  });
});
