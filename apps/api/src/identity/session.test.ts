// The routes /session and both guards, through the real AppModule and a real SQLite database
// (ADR-0007), on a free port of 127.0.0.1.
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@tandem/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import type { AppConfig } from '../config/app-config.js';
import { configureApp } from '../configure-app.js';
import { createTemporaryDatabase, type TemporaryDatabase } from '../testing/temporary-database.js';

let database: TemporaryDatabase;
let app: INestApplication;
let url: string;
let webOrigin: string;
let aliceId: string;

beforeAll(async () => {
  database = createTemporaryDatabase();
  ({ id: aliceId } = await database.prisma.trainer.create({
    data: {
      displayName: 'Alice Martin',
      maxTheoryBlockMin: 45,
      dayLengthMin: 420,
      breakEveryMin: 90,
    },
  }));
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaClient)
    .useValue(database.prisma)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
  webOrigin = app.get<ConfigService<AppConfig, true>>(ConfigService).get('WEB_ORIGIN', {
    infer: true,
  });
});

afterAll(async () => {
  await app.close();
  await database.remove();
});

/** A request as the front sends it: from its origin, with the session cookie if there is one. */
const send = (method: string, cookie?: string, body?: unknown, origin: string | null = webOrigin) =>
  fetch(`${url}/session`, {
    method,
    headers: {
      ...(origin === null ? {} : { origin }),
      ...(cookie === undefined ? {} : { cookie }),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** The `name=value` part of the Set-Cookie header, as a browser would send it back. */
const sessionCookieOf = (response: Response): string =>
  (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

const openSession = async (): Promise<string> => {
  const response = await send('POST', undefined, { trainerId: aliceId });
  expect(response.status).toBe(204);
  return sessionCookieOf(response);
};

describe('session', () => {
  it('opens a session for a known trainer with a signed, httpOnly, strict cookie', async () => {
    const response = await send('POST', undefined, { trainerId: aliceId });

    expect(response.status).toBe(204);
    const setCookie = response.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^tandem_session=s%3Aj%3A/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).toContain('Max-Age=28800');
  });

  it('gives the current trainer to the holder of the cookie', async () => {
    const cookie = await openSession();

    const response = await send('GET', cookie);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      trainerId: aliceId,
      displayName: 'Alice Martin',
    });
  });

  it('refuses an unknown trainer with the same bare 401, without saying they do not exist', async () => {
    const response = await send('POST', undefined, {
      trainerId: '0b6c3c1e-8f2a-4d7e-9a51-2f4d6b8c1a3e',
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ statusCode: 401 });
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('refuses a trainer id that is not a UUID', async () => {
    const response = await send('POST', undefined, { trainerId: 'admin' });

    expect(response.status).toBe(400);
  });

  it('refuses a request without a session (closed by default)', async () => {
    const response = await send('GET');

    expect(response.status).toBe(401);
  });

  it('refuses a cookie whose content was changed, as its signature no longer matches', async () => {
    const cookie = await openSession();
    const forged = cookie.replace(aliceId, '0b6c3c1e-8f2a-4d7e-9a51-2f4d6b8c1a3e');
    expect(forged).not.toBe(cookie);

    const response = await send('GET', forged);

    expect(response.status).toBe(401);
  });

  it('refuses an unsigned cookie that holds a valid session', async () => {
    const value = JSON.stringify({ trainerId: aliceId, expiresAt: Date.now() + 60_000 });

    const response = await send('GET', `tandem_session=${encodeURIComponent(`j:${value}`)}`);

    expect(response.status).toBe(401);
  });

  it('ends the session of a trainer removed from the database', async () => {
    const { id } = await database.prisma.trainer.create({
      data: { displayName: 'Bob', maxTheoryBlockMin: 45, dayLengthMin: 420, breakEveryMin: 90 },
    });
    const opened = await send('POST', undefined, { trainerId: id });
    const cookie = sessionCookieOf(opened);
    await database.prisma.trainer.delete({ where: { id } });

    const response = await send('GET', cookie);

    expect(response.status).toBe(401);
  });

  it('closes the session by clearing the cookie', async () => {
    const cookie = await openSession();

    const response = await send('DELETE', cookie);

    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toMatch(
      /^tandem_session=;.*Expires=Thu, 01 Jan 1970/,
    );
  });

  it('allows the front to send its cookie (CORS with credentials)', async () => {
    const response = await send('GET');

    expect(response.headers.get('access-control-allow-origin')).toBe(webOrigin);
    expect(response.headers.get('access-control-allow-credentials')).toBe('true');
  });
});

describe('origin guard', () => {
  it('refuses to open a session from another origin (403)', async () => {
    const response = await send('POST', undefined, { trainerId: aliceId }, 'http://localhost:5000');

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ statusCode: 403 });
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('refuses a request that changes something without an Origin header', async () => {
    const response = await send('POST', undefined, { trainerId: aliceId }, null);

    expect(response.status).toBe(403);
  });

  it('refuses a forged request before asking who sends it (403, not 401)', async () => {
    const response = await send('DELETE', undefined, undefined, 'http://localhost:5000');

    expect(response.status).toBe(403);
  });

  it('refuses a forged request even with a valid session', async () => {
    const cookie = await openSession();

    const response = await send('DELETE', cookie, undefined, 'http://localhost:5000');

    expect(response.status).toBe(403);
  });

  it('lets a reading request through without an Origin header', async () => {
    const cookie = await openSession();

    const response = await send('GET', cookie, undefined, null);

    expect(response.status).toBe(200);
  });
});
