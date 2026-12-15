// The routes /learner-groups and /group-personas through the real AppModule, its guards and a real SQLite database
// (ADR-0007), on a free port of 127.0.0.1 (testing/test-app.ts).
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type {
  GroupDescription,
  GroupPersona,
  LearnerGroup,
  NewLearnerGroup,
} from '@tandem/schemas';
import { addMonths, MAX_SESSION_MONTHS } from '@tandem/schemas/days';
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
  await database.delete();
});

// Days counted from today: a fixed date would make the tests fail once it is past.
const today = new Date().toISOString().slice(0, 10);
const endDate = addMonths(today, 3);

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
  endDate,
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
    const group = (await response.json()) as LearnerGroup;
    expect(group.endDate).toBe(endDate);
    const { profile } = group;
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
    expect(profile.groupId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('refuses a persona id: the persona prefills the form, it is not saved', async () => {
    const response = await post(cookies.alice, { ...newGroup(), presetId: 'upskilling' });

    expect(response.status).toBe(400);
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

  it('refuses a session already over, or ending after MAX_SESSION_MONTHS, and writes nothing', async () => {
    const before = await database.prisma.learnerGroup.count();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const afterTheLatest = addMonths(today, MAX_SESSION_MONTHS + 1);
    for (const outOfRange of [yesterday, afterTheLatest]) {
      const response = await post(cookies.alice, { ...newGroup(), endDate: outOfRange });

      expect(response.status).toBe(422);
      await expect(response.json()).resolves.toEqual({
        statusCode: 422,
        errorCode: 'END_DATE_OUT_OF_RANGE',
      });
    }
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

describe('PUT /learner-groups/:groupId/profile', () => {
  /** The group after a few sessions: participation is better, levels of loops went up. */
  const nextDescription = (): GroupDescription => ({
    ...newGroup().description,
    participation: 'MEDIUM',
    competencies: [{ code: 'DEV-LOOPS', levels: { '0': 2, '1': 5, '2': 4, '3': 1, unknown: 0 } }],
  });

  const put = (groupId: string, cookie: string, body: unknown) =>
    fetch(`${url}/learner-groups/${groupId}/profile`, {
      method: 'PUT',
      headers: { origin: webOrigin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  /** The group as stored now, read through the API. */
  const read = async (groupId: string): Promise<LearnerGroup> =>
    (await (await get(`/learner-groups/${groupId}`, cookies.alice)).json()) as LearnerGroup;

  it('replaces the description and moves the profile to the next version', async () => {
    const created = await createGroup(cookies.alice);
    const { groupId } = created.profile;

    const response = await put(groupId, cookies.alice, {
      description: nextDescription(),
      expectedVersion: 1,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const { profile, endDate } = (await response.json()) as LearnerGroup;
    expect(profile).toMatchObject({
      ...nextDescription(),
      groupId,
      sources: ['TRAINER'],
      version: 2,
    });
    expect(endDate).toBe(created.endDate);
    await expect(read(groupId)).resolves.toEqual({ profile, endDate });
  });

  it('refuses an update made from an older version, and keeps the newer one', async () => {
    const { groupId } = (await createGroup(cookies.alice)).profile;
    // First tab: version 1 → 2.
    expect(
      (await put(groupId, cookies.alice, { description: nextDescription(), expectedVersion: 1 }))
        .status,
    ).toBe(200);

    // Second tab, still on version 1.
    const response = await put(groupId, cookies.alice, {
      description: newGroup().description,
      expectedVersion: 1,
    });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      statusCode: 409,
      errorCode: 'VERSION_CONFLICT',
    });
    const stored = await read(groupId);
    expect(stored.profile.version).toBe(2);
    expect(stored.profile.participation).toBe('MEDIUM');
  });

  it("answers another trainer's group with a bare 404, and leaves it unchanged", async () => {
    const created = await createGroup(cookies.alice);
    const { groupId } = created.profile;

    const response = await put(groupId, cookies.bob, {
      description: nextDescription(),
      expectedVersion: 1,
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ statusCode: 404 });
    await expect(read(groupId)).resolves.toEqual(created);
  });

  it('refuses to move a group to another training', async () => {
    const created = await createGroup(cookies.alice);
    const description: GroupDescription = {
      ...nextDescription(),
      trainingCode: 'NET',
      competencies: [{ code: 'NET-VLAN', levels: { '0': 12, '1': 0, '2': 0, '3': 0, unknown: 0 } }],
    };

    const response = await put(created.profile.groupId, cookies.alice, {
      description,
      expectedVersion: 1,
    });

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      statusCode: 422,
      errorCode: 'TRAINING_CHANGED',
    });
  });

  it('refuses a competency missing from the framework, and keeps the previous levels', async () => {
    const created = await createGroup(cookies.alice);
    const description: GroupDescription = {
      ...nextDescription(),
      competencies: [
        { code: 'DEV-UNKNOWN', levels: { '0': 12, '1': 0, '2': 0, '3': 0, unknown: 0 } },
      ],
    };

    const response = await put(created.profile.groupId, cookies.alice, {
      description,
      expectedVersion: 1,
    });

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      statusCode: 422,
      errorCode: 'UNKNOWN_COMPETENCY',
    });
    // The levels deleted in the transaction came back with its rollback.
    await expect(read(created.profile.groupId)).resolves.toEqual(created);
  });

  it('refuses an invalid description or a missing version', async () => {
    const { groupId } = (await createGroup(cookies.alice)).profile;

    const minority = await put(groupId, cookies.alice, {
      description: {
        ...nextDescription(),
        backgrounds: [
          { sector: 'COMMERCE_SALES', count: 11 },
          { sector: 'HEALTH_CARE', count: 1 },
        ],
      },
      expectedVersion: 1,
    });
    const noVersion = await put(groupId, cookies.alice, { description: nextDescription() });

    expect(minority.status).toBe(400);
    expect(noVersion.status).toBe(400);
  });
});

describe('DELETE /learner-groups/:groupId', () => {
  const remove = (groupId: string, cookie: string, origin: string = webOrigin) =>
    fetch(`${url}/learner-groups/${groupId}`, { method: 'DELETE', headers: { origin, cookie } });

  it('deletes the group and its levels: it is no longer found', async () => {
    const { groupId } = (await createGroup(cookies.alice)).profile;

    const response = await remove(groupId, cookies.alice);

    expect(response.status).toBe(204);
    expect((await get(`/learner-groups/${groupId}`, cookies.alice)).status).toBe(404);
    await expect(database.prisma.groupCompetencyLevel.count({ where: { groupId } })).resolves.toBe(
      0,
    );
  });

  it("answers another trainer's group with a bare 404, and keeps it", async () => {
    const created = await createGroup(cookies.alice);
    const { groupId } = created.profile;

    const response = await remove(groupId, cookies.bob);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ statusCode: 404 });
    const stored = await get(`/learner-groups/${groupId}`, cookies.alice);
    await expect(stored.json()).resolves.toEqual(created);
  });

  it('answers a group already deleted with a 404', async () => {
    const { groupId } = (await createGroup(cookies.alice)).profile;
    expect((await remove(groupId, cookies.alice)).status).toBe(204);

    expect((await remove(groupId, cookies.alice)).status).toBe(404);
  });

  it('refuses a deletion sent from another origin, and keeps the group', async () => {
    const { groupId } = (await createGroup(cookies.alice)).profile;

    const response = await remove(groupId, cookies.alice, 'http://localhost:5000');

    expect(response.status).toBe(403);
    expect((await get(`/learner-groups/${groupId}`, cookies.alice)).status).toBe(200);
  });

  it('refuses a group id that is not a UUID', async () => {
    expect((await remove('not-a-uuid', cookies.alice)).status).toBe(400);
  });
});

describe('GET /group-personas', () => {
  it('lists the personas of data/personas.json, shared by every training', async () => {
    const response = await get('/group-personas', cookies.alice);

    expect(response.status).toBe(200);
    const personas = (await response.json()) as GroupPersona[];
    expect(personas.map((persona) => persona.id)).toEqual([
      'beginner',
      'career-change',
      'recent-graduate',
      'upskilling',
      'mixed-group',
    ]);
  });

  it('refuses a request without a session with a bare 401', async () => {
    const response = await get('/group-personas');

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ statusCode: 401 });
  });
});
