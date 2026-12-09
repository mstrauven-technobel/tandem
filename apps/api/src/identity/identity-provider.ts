// Port IdentityProvider: who is calling? In V1, a fictitious trainer chosen in the front and kept in
// a signed session cookie (ADR-0009); in V3, an OpenID Connect provider. Nothing of Express here.
import type { TrainerIdentity } from '@tandem/schemas';

/** What an adapter may read from a request: its headers and the cookies whose signature is valid. */
export interface IdentityRequest {
  headers: Readonly<Record<string, string | string[] | undefined>>;
  signedCookies: Readonly<Record<string, unknown>>;
}

export interface IdentityProvider {
  /** `undefined` when the request has no valid session: the guard answers 401. */
  identify(request: IdentityRequest): Promise<TrainerIdentity | undefined>;
}

export const IDENTITY_PROVIDER = Symbol('IdentityProvider');
