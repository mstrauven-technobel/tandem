// The route through the real API (guards, pipe, filter), with a temporary database.
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { startTestApp } from '../../testing/test-app.js';

let database: TemporaryDatabase;
let prisma: PrismaClient;
let app: INestApplication;
let url: string;
let webOrigin: string;
let cookie: string;
let aliceId: string;
let bobId: string;

/** A plan waiting for validation, with a remaining error: the trainer may still approve it. */
const pendingGeneration = (trainerId: string) =>
  prisma.generation.create({
    data: {
      trainerId,
      kind: 'LESSON_PLAN',
      settings: {},
      content: { storyline: { context: 'Contexte', hooks: [] }, days: [] },
      valid: false,
      attempts: 4,
      remainingErrors: [{ rule: 'THEORY_TOTAL', location: {} }],
      reviewNotes: [],
    },
  });

const approve = (
  generationId: string,
  headers: Record<string, string> = { origin: webOrigin, cookie },
) => fetch(`${url}/generations/${generationId}/approve`, { method: 'POST', headers });

beforeAll(async () => {
  database = createTemporaryDatabase();
  ({ prisma } = database);
  const trainer = (displayName: string) =>
    prisma.trainer.create({
      data: { displayName, maxTheoryBlockMin: 45, dayLengthMin: 420, breakEveryMin: 90 },
    });
  ({ id: aliceId } = await trainer('Alice Martin'));
  ({ id: bobId } = await trainer('Bob Durand'));

  ({ app, url, webOrigin } = await startTestApp({ prisma }));
  const session = await fetch(`${url}/session`, {
    method: 'POST',
    headers: { origin: webOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ trainerId: aliceId }),
  });
  cookie = (session.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
});

afterAll(async () => {
  await app.close();
  await database.remove();
});

describe('POST /generations/:generationId/approve', () => {
  it('approves the trainer’s pending generation, even with remaining errors', async () => {
    const { id } = await pendingGeneration(aliceId);

    const response = await approve(id);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = (await response.json()) as { validatedAt: string };
    expect(body).toEqual({ generationId: id, status: 'APPROVED', validatedAt: body.validatedAt });
    const stored = await prisma.generation.findUniqueOrThrow({ where: { id } });
    expect(stored.status).toBe('APPROVED');
    expect(stored.validatedAt?.toISOString()).toBe(body.validatedAt);
  });

  it('answers 409 GENERATION_NOT_PENDING for one already approved', async () => {
    const { id } = await pendingGeneration(aliceId);
    await approve(id);

    const response = await approve(id);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ errorCode: 'GENERATION_NOT_PENDING' });
  });

  it('answers 409 for a rejected one, which stays rejected', async () => {
    const { id } = await pendingGeneration(aliceId);
    await prisma.generation.update({ where: { id }, data: { status: 'REJECTED' } });

    expect((await approve(id)).status).toBe(409);
    await expect(prisma.generation.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({
      status: 'REJECTED',
      validatedAt: null,
    });
  });

  it('answers 404 for another trainer’s generation, as for one that does not exist (A01)', async () => {
    const { id } = await pendingGeneration(bobId);

    expect((await approve(id)).status).toBe(404);
    expect((await approve(crypto.randomUUID())).status).toBe(404);
    await expect(prisma.generation.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({
      status: 'PENDING_VALIDATION',
    });
  });

  it('answers 400 for an id that is not a UUID', async () => {
    expect((await approve('not-a-uuid')).status).toBe(400);
  });

  it('refuses another origin (403) and a missing session (401)', async () => {
    const { id } = await pendingGeneration(aliceId);

    expect((await approve(id, { origin: 'http://evil.test', cookie })).status).toBe(403);
    expect((await approve(id, { origin: webOrigin })).status).toBe(401);
    await expect(prisma.generation.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({
      status: 'PENDING_VALIDATION',
    });
  });
});
