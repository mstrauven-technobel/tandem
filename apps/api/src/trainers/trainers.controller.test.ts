// The route /trainers/me through the real AppModule, its guards and a real SQLite database
// (ADR-0007), on a free port of 127.0.0.1 (testing/test-app.ts).
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTemporaryDatabase, type TemporaryDatabase } from '../testing/temporary-database.js';
import { startTestApp } from '../testing/test-app.js';

let database: TemporaryDatabase;
let app: INestApplication;
let url: string;
let webOrigin: string;
let aliceId: string;
let bobId: string;
/** Stored with a theory block longer than the day: SQLite accepts it, TrainerSchema does not. */
let brokenId: string;

const createTrainer = async (prisma: PrismaClient, displayName: string, maxTheoryBlockMin = 45) =>
  (
    await prisma.trainer.create({
      data: { displayName, maxTheoryBlockMin, dayLengthMin: 420, breakEveryMin: 90 },
    })
  ).id;

beforeAll(async () => {
  database = createTemporaryDatabase();
  const { prisma } = database;
  await prisma.training.createMany({
    data: [
      { code: 'DEV', label: 'Développeur' },
      { code: 'NET', label: 'Réseaux' },
    ],
  });
  await prisma.teachingMethod.createMany({
    data: [
      { code: 'LIVE_CODING', name: 'Live coding' },
      { code: 'ESCAPE_GAME', name: 'Escape game' },
      { code: 'ROLE_PLAY', name: 'Jeu de rôle' },
    ],
  });

  aliceId = await createTrainer(prisma, 'Alice Martin');
  bobId = await createTrainer(prisma, 'Bob Durand');
  brokenId = await createTrainer(prisma, 'Chloé Leroy', 600);
  await prisma.trainerTraining.createMany({
    data: [
      { trainerId: aliceId, trainingCode: 'NET' },
      { trainerId: aliceId, trainingCode: 'DEV' },
      { trainerId: bobId, trainingCode: 'NET' },
      { trainerId: brokenId, trainingCode: 'DEV' },
    ],
  });
  await prisma.trainerMethod.createMany({
    data: [
      { trainerId: aliceId, methodCode: 'LIVE_CODING', comfort: 'COMFORTABLE' },
      {
        trainerId: aliceId,
        methodCode: 'ESCAPE_GAME',
        excluded: true,
        exclusionReason: 'TOO_COMPLEX_TO_SET_UP',
      },
      { trainerId: aliceId, methodCode: 'ROLE_PLAY', excluded: true },
      { trainerId: bobId, methodCode: 'ROLE_PLAY', comfort: 'TO_DISCOVER' },
    ],
  });

  ({ app, url, webOrigin } = await startTestApp({ prisma }));
});

afterAll(async () => {
  await app.close();
  await database.remove();
});

/** Opens a session as the front does, and returns the cookie to send back. */
const openSession = async (trainerId: string): Promise<string> => {
  const response = await fetch(`${url}/session`, {
    method: 'POST',
    headers: { origin: webOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ trainerId }),
  });
  expect(response.status).toBe(204);
  return (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
};

const get = (path: string, cookie?: string) =>
  fetch(`${url}${path}`, { headers: cookie === undefined ? {} : { cookie } });

describe('GET /trainers/me', () => {
  it('gives the current trainer their own profile, with comfort levels and exclusions', async () => {
    const response = await get('/trainers/me', await openSession(aliceId));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      trainerId: aliceId,
      displayName: 'Alice Martin',
      trainings: ['DEV', 'NET'],
      planPreferences: { dayLengthMin: 420, maxTheoryBlockMin: 45, breakEveryMin: 90 },
      methodComfort: [{ methodCode: 'LIVE_CODING', level: 'COMFORTABLE' }],
      excludedMethods: [
        { methodCode: 'ESCAPE_GAME', reason: 'TOO_COMPLEX_TO_SET_UP' },
        { methodCode: 'ROLE_PLAY' },
      ],
    });
  });

  it('asks the browser not to keep the profile in its cache', async () => {
    const response = await get('/trainers/me', await openSession(aliceId));

    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('gives each trainer their own profile, never the profile of another', async () => {
    const response = await get('/trainers/me', await openSession(bobId));

    expect(response.status).toBe(200);
    const profile = (await response.json()) as { trainerId: string; methodComfort: unknown };
    expect(profile.trainerId).toBe(bobId);
    expect(profile.methodComfort).toEqual([{ methodCode: 'ROLE_PLAY', level: 'TO_DISCOVER' }]);
  });

  it('refuses a request without a session with a bare 401', async () => {
    const response = await get('/trainers/me');

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ statusCode: 401 });
  });

  it('answers a bare 500 when the stored preferences break a rule the database does not hold', async () => {
    const response = await get('/trainers/me', await openSession(brokenId));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ statusCode: 500 });
  });
});
