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
/** Changes their preferences: kept apart so that the reads of Alice and Bob stay as seeded. */
let danId: string;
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
  danId = await createTrainer(prisma, 'Dan Petit');
  brokenId = await createTrainer(prisma, 'Chloé Leroy', 600);
  await prisma.trainerTraining.createMany({
    data: [
      { trainerId: aliceId, trainingCode: 'NET' },
      { trainerId: aliceId, trainingCode: 'DEV' },
      { trainerId: bobId, trainingCode: 'NET' },
      { trainerId: brokenId, trainingCode: 'DEV' },
      { trainerId: danId, trainingCode: 'DEV' },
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
      { trainerId: danId, methodCode: 'ROLE_PLAY', comfort: 'TO_DISCOVER' },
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

describe('PUT /trainers/me/preferences', () => {
  const preferences = () => ({
    planPreferences: { dayLengthMin: 390, maxTheoryBlockMin: 30, breakEveryMin: 75 },
    methodComfort: [{ methodCode: 'LIVE_CODING', level: 'TO_DISCOVER' }],
    excludedMethods: [{ methodCode: 'ESCAPE_GAME', reason: 'ROOM_NOT_SUITABLE' }],
  });
  const put = (body: unknown, cookie: string, origin: string = webOrigin) =>
    fetch(`${url}/trainers/me/preferences`, {
      method: 'PUT',
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const profileOf = async (trainerId: string) =>
    (await (await get('/trainers/me', await openSession(trainerId))).json()) as Record<
      string,
      unknown
    >;

  it("replaces the trainer's preferences and gives back the profile", async () => {
    const response = await put(preferences(), await openSession(danId));

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    // ROLE_PLAY, in neither list, goes back to "not set".
    const expected = {
      trainerId: danId,
      displayName: 'Dan Petit',
      trainings: ['DEV'],
      ...preferences(),
    };
    await expect(response.json()).resolves.toEqual(expected);
    await expect(profileOf(danId)).resolves.toEqual(expected);
  });

  it("changes only the sender's preferences, never another trainer's", async () => {
    const bobBefore = await profileOf(bobId);

    expect((await put(preferences(), await openSession(danId))).status).toBe(200);

    await expect(profileOf(bobId)).resolves.toEqual(bobBefore);
  });

  it('refuses a theory block longer than the day, and keeps the previous preferences', async () => {
    const cookie = await openSession(danId);
    expect((await put(preferences(), cookie)).status).toBe(200);

    const response = await put(
      {
        ...preferences(),
        planPreferences: { dayLengthMin: 420, maxTheoryBlockMin: 450, breakEveryMin: 90 },
      },
      cookie,
    );

    expect(response.status).toBe(400);
    expect((await profileOf(danId)).planPreferences).toEqual(preferences().planPreferences);
  });

  it('refuses a method missing from the catalogue, and keeps the previous preferences', async () => {
    const cookie = await openSession(danId);
    expect((await put(preferences(), cookie)).status).toBe(200);

    const response = await put(
      { ...preferences(), methodComfort: [{ methodCode: 'UNKNOWN_METHOD', level: 'COMFORTABLE' }] },
      cookie,
    );

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      statusCode: 422,
      errorCode: 'UNKNOWN_METHOD',
    });
    await expect(profileOf(danId)).resolves.toMatchObject(preferences());
  });

  it('refuses a trainer id or a name in the body: only the preferences change', async () => {
    const response = await put({ ...preferences(), trainerId: bobId }, await openSession(danId));

    expect(response.status).toBe(400);
  });

  it('refuses a change sent from another origin', async () => {
    const response = await put(preferences(), await openSession(danId), 'http://localhost:5000');

    expect(response.status).toBe(403);
  });

  it('refuses a request without a session with a bare 401', async () => {
    const response = await fetch(`${url}/trainers/me/preferences`, {
      method: 'PUT',
      headers: { origin: webOrigin, 'content-type': 'application/json' },
      body: JSON.stringify(preferences()),
    });

    expect(response.status).toBe(401);
  });
});

describe('GET /teaching-methods', () => {
  it('lists the catalogue of methods by name, the same for every trainer', async () => {
    const response = await get('/teaching-methods', await openSession(bobId));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([
      { code: 'ESCAPE_GAME', name: 'Escape game' },
      { code: 'ROLE_PLAY', name: 'Jeu de rôle' },
      { code: 'LIVE_CODING', name: 'Live coding' },
    ]);
  });

  it('refuses a request without a session with a bare 401', async () => {
    expect((await get('/teaching-methods')).status).toBe(401);
  });
});
