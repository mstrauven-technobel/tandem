import { describe, expect, it } from 'vitest';
import {
  newSessionCookie,
  SESSION_DURATION_MS,
  sessionCookieOptions,
  sessionTrainerId,
} from './session-cookie.js';

const TRAINER_ID = '0b6c3c1e-8f2a-4d7e-9a51-2f4d6b8c1a3e';
const NOW = Date.UTC(2026, 11, 7, 9, 0);

describe('session cookie', () => {
  it('expires eight hours after it is opened', () => {
    expect(newSessionCookie(TRAINER_ID, NOW)).toEqual({
      trainerId: TRAINER_ID,
      expiresAt: NOW + SESSION_DURATION_MS,
    });
    expect(SESSION_DURATION_MS).toBe(8 * 60 * 60 * 1000);
  });

  it('gives the trainer of a session that has not expired', () => {
    const cookie = newSessionCookie(TRAINER_ID, NOW);

    expect(sessionTrainerId(cookie, cookie.expiresAt - 1)).toBe(TRAINER_ID);
  });

  it('refuses a session at its expiry, whatever the browser kept', () => {
    const cookie = newSessionCookie(TRAINER_ID, NOW);

    expect(sessionTrainerId(cookie, cookie.expiresAt)).toBeUndefined();
  });

  it('refuses a cookie with a bad signature (false), no cookie, or another shape', () => {
    expect(sessionTrainerId(false, NOW)).toBeUndefined();
    expect(sessionTrainerId(undefined, NOW)).toBeUndefined();
    expect(sessionTrainerId(TRAINER_ID, NOW)).toBeUndefined();
    expect(sessionTrainerId({ trainerId: 'admin', expiresAt: NOW + 1 }, NOW)).toBeUndefined();
  });

  it('keeps the cookie away from JavaScript and other sites, and secure only over HTTPS', () => {
    expect(sessionCookieOptions('http://localhost:4200')).toEqual({
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      secure: false,
    });
    expect(sessionCookieOptions('https://tandem.example').secure).toBe(true);
  });
});
