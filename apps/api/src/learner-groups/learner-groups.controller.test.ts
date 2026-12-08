// The routes /learner-groups through the real AppModule, its guards and a real SQLite database
// (ADR-0007), on a free port of 127.0.0.1 (testing/test-app.ts).
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type { LearnerGroup, NewLearnerGroup } from '@tandem/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTemporaryDatabase, type TemporaryDatabase } from '../testing/temporary-database.js';
import { startTestApp } from '../testing/test-app.js';

let database: TemporaryDatabase;
let app: INestApplication;
let url: string;
let webOrigin: string;
const cookies: Record<'alice' | 'bob' | 'chloe', string> = { alice: '', bob: '', chloe: '' };

const createTrainer = async (prisma: PrismaClient, displayName: string): Promise<string> => {
  const { id } = await prisma.trainer.create({
    data: {
      displayName,
      maxTheoryBlockMin: 45,
      dayLengthMin: 420,
      breakEveryMin: 90,
      trainings: { create: [{ trainingCode: 'DEV' }] },
    },
  });
  return id;
};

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

beforeAll(async () => {
  database = createTemporaryDatabase();
  const { prisma } = database;
  await prisma.training.createMany({
    data: [
      { code: 'DEV', label: 'Développeur' },
      { code: 'NET', label: 'Réseaux' },
    ],
  });
  await prisma.competency.createMany({
    data: ['DEV-LOOPS', 'DEV-VARIABLES'].map((code) => ({
      code,
      trainingCode: 'DEV',
      label: code,
      levelDescriptions: ['0', '1', '2', '3'],
    })),
  });
  const aliceId = await createTrainer(prisma, 'Alice Martin');
  const bobId = await createTrainer(prisma, 'Bob Durand');
  const chloeId = await createTrainer(prisma, 'Chloé Leroy');

  ({ app, url, webOrigin } = await startTestApp({ prisma }));
  cookies.alice = await openSession(aliceId);
  cookies.bob = await openSession(bobId);
  cookies.chloe = await openSession(chloeId);
});

afterAll(async () => {
  await app.close();
  await database.remove();
});

// 12 learners: every total (sectors, ranges, levels of each competency) adds up to 12.
const newGroup = (): NewLearnerGroup => ({
  description: {
    trainingCode: 'DEV',
    size: 12,
    backgrounds: [
      { sector: 'COMMERCE_SALES', count: 7 },
      { sector: 'OTHER', count: 5 },
    ],
    experience: [{ range: '3-5', count: 12 }],
    competencies: [
      { code: 'DEV-VARIABLES', levels: { '0': 2, '1': 5, '2': 4, '3': 1, unknown: 0 } },
      { code: 'DEV-LOOPS', levels: { '0': 6, '1': 3, '2': 1, '3': 0, unknown: 2 } },
    ],
    softSkills: [{ code: 'TEAMWORK', count: 6 }],
    participation: 'LOW',
  },
  endDate: '2027-03-31',
});

const post = (cookie: string, body: unknown) =>
  fetch(`${url}/learner-groups`, {
    method: 'POST',
    headers: { origin: webOrigin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const get = (path: string, cookie?: string) =>
  fetch(`${url}${path}`, { headers: cookie === undefined ? {} : { cookie } });

/** Creates a group through the API and returns it. */
const createGroup = async (cookie: string): Promise<LearnerGroup> => {
  const response = await post(cookie, newGroup());
  expect(response.status).toBe(201);
  return (await response.json()) as LearnerGroup;
};

describe('POST /learner-groups', () => {
  it('creates version 1 of the group, entered by its trainer, with its end date', async () => {
    const response = await post(cookies.alice, newGroup());

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const { profile, endDate } = (await response.json()) as LearnerGroup;
    expect(endDate).toBe('2027-03-31');
    expect(profile).toMatchObject({
      ...newGroup().description,
      // Sorted by code on the way back: the order of the table, not of the form.
      competencies: [
        newGroup().description.competencies[1],
        newGroup().description.competencies[0],
      ],
      sources: ['TRAINER'],
      version: 1,
    });
    expect(profile).not.toHaveProperty('presetId');
    expect(profile.groupId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('refuses a group of a training the trainer does not teach', async () => {
    const body = newGroup();
    body.description.trainingCode = 'NET';
    body.description.competencies = [
      { code: 'NET-VLAN', levels: { '0': 12, '1': 0, '2': 0, '3': 0, unknown: 0 } },
    ];

    const response = await post(cookies.alice, body);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      statusCode: 403,
      errorCode: 'TRAINING_NOT_TAUGHT',
    });
  });

  it('refuses a sector of a single learner, who could be recognized', async () => {
    const body = newGroup();
    body.description.backgrounds = [
      { sector: 'COMMERCE_SALES', count: 11 },
      { sector: 'HEALTH_CARE', count: 1 },
    ];

    const response = await post(cookies.alice, body);

    expect(response.status).toBe(400);
  });

  it('refuses what the server sets, such as the version', async () => {
    const response = await post(cookies.alice, { ...newGroup(), version: 7 });

    expect(response.status).toBe(400);
  });

  it('refuses a competency missing from the framework, and writes nothing', async () => {
    const before = await database.prisma.learnerGroup.count();
    const body = newGroup();
    body.description.competencies = [
      { code: 'DEV-UNKNOWN', levels: { '0': 12, '1': 0, '2': 0, '3': 0, unknown: 0 } },
    ];

    const response = await post(cookies.alice, body);

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      statusCode: 422,
      errorCode: 'UNKNOWN_COMPETENCY',
    });
    expect(await database.prisma.learnerGroup.count()).toBe(before);
  });
});

describe('GET /learner-groups', () => {
  it("lists the current trainer's groups only, the most recently changed first", async () => {
    const first = await createGroup(cookies.chloe);
    const second = await createGroup(cookies.chloe);
    await createGroup(cookies.bob);
    // Two groups created in the same millisecond would have the same date: set it apart.
    await database.prisma.learnerGroup.update({
      where: { id: first.profile.groupId },
      data: { updatedAt: new Date('2026-01-01T00:00:00Z') },
    });

    const response = await get('/learner-groups', cookies.chloe);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const groups = (await response.json()) as LearnerGroup[];
    expect(groups.map(({ profile }) => profile.groupId)).toEqual([
      second.profile.groupId,
      first.profile.groupId,
    ]);
  });

  it('refuses a request without a session with a bare 401', async () => {
    const response = await get('/learner-groups');

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ statusCode: 401 });
  });
});

describe('GET /learner-groups/:groupId', () => {
  it('gives the trainer their own group', async () => {
    const created = await createGroup(cookies.alice);

    const response = await get(`/learner-groups/${created.profile.groupId}`, cookies.alice);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(created);
  });

  it("answers another trainer's group with a bare 404, as for a group that does not exist", async () => {
    const created = await createGroup(cookies.alice);

    const others = await get(`/learner-groups/${created.profile.groupId}`, cookies.bob);
    const missing = await get(`/learner-groups/${crypto.randomUUID()}`, cookies.bob);

    expect(others.status).toBe(404);
    await expect(others.json()).resolves.toEqual({ statusCode: 404 });
    expect(missing.status).toBe(404);
  });

  it('refuses a group id that is not a UUID', async () => {
    const response = await get('/learner-groups/1', cookies.alice);

    expect(response.status).toBe(400);
  });

  it('answers a bare 500 when a stored profile breaks a rule the database does not hold', async () => {
    const created = await createGroup(cookies.alice);
    // A JSON column accepts anything: here a sector of one learner, refused by GroupProfileSchema.
    await database.prisma.learnerGroup.update({
      where: { id: created.profile.groupId },
      data: {
        backgrounds: [
          { sector: 'COMMERCE_SALES', count: 11 },
          { sector: 'HEALTH_CARE', count: 1 },
        ],
      },
    });

    const response = await get(`/learner-groups/${created.profile.groupId}`, cookies.alice);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ statusCode: 500 });
  });
});
