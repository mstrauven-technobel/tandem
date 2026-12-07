// The session cookie of the simulated identity (ADR-0009): `{ trainerId, expiresAt }`, signed with
// SESSION_SECRET by cookie-parser. The signature says the API wrote it; the expiry, checked here and
// not only by the browser, bounds the life of a stolen copy.
import { z } from 'zod';

export const SESSION_COOKIE = 'tandem_session';

export const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

const SessionCookieSchema = z.object({
  trainerId: z.uuid(),
  /** Milliseconds since the epoch. */
  expiresAt: z.number().int(),
});

export type SessionCookie = z.infer<typeof SessionCookieSchema>;

export const newSessionCookie = (trainerId: string, now: number): SessionCookie => ({
  trainerId,
  expiresAt: now + SESSION_DURATION_MS,
});

/**
 * The trainer id of a valid, unexpired session, else `undefined`. `value` comes from
 * `signedCookies`: cookie-parser gives `false` for a bad signature, and a signed value may still be
 * of an older shape, hence the schema.
 */
export function sessionTrainerId(value: unknown, now: number): string | undefined {
  const parsed = SessionCookieSchema.safeParse(value);
  if (!parsed.success || parsed.data.expiresAt <= now) return undefined;
  return parsed.data.trainerId;
}

/**
 * The same options to set and to clear the cookie: a browser only clears an identical one. Not
 * `signed`, which Express would also apply to the empty value of a cleared cookie.
 */
export const sessionCookieOptions = (webOrigin: string) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  path: '/',
  // Only over HTTPS: in V1 the API is local and plain HTTP.
  secure: webOrigin.startsWith('https:'),
});
