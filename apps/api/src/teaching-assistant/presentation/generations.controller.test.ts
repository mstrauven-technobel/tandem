// The route through the real API (guards, pipe, filter), with a temporary database.
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type { GenerationDetail, GenerationSummary, GeneratedTeachingMethod } from '@tandem/schemas';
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

const planSettings = {
  dayCount: 1,
  theoryDurationMin: 45,
  dayLengthMin: 420,
  maxTheoryBlockMin: 45,
  breakEveryMin: 90,
  imposedActivities: [],
};
const plan = {
  storyline: { context: 'Contexte', hooks: [] },
  days: [{ day: 1, blocks: [{ kind: 'PRACTICE' as const, title: 'Exercice', durationMin: 30 }] }],
};
const card: GeneratedTeachingMethod = {
  methodCode: 'ROLE_PLAY',
  title: 'La boucle while en jeu de rôle',
  justification: { text: 'Un groupe peu participatif entre par le concret.', sources: [] },
  steps: [
    { title: 'Jeu de rôle', durationMin: 30, instructions: 'Un apprenant joue la condition.' },
  ],
  materials: [],
  variant: 'En binômes.',
  content: [{ title: 'La boucle while', text: 'Elle répète son bloc.', sources: [] }],
};

/** A plan waiting for validation, with a remaining error: the trainer may still approve it. */
const pendingGeneration = (trainerId: string, createdAt?: Date) =>
  prisma.generation.create({
    data: {
      trainerId,
      kind: 'LESSON_PLAN',
      // As stored by the API: the request's training and notion next to the plan settings.
      settings: { trainingCode: 'DEV', notion: 'La boucle for', ...planSettings },
      content: plan,
      ...(createdAt && { createdAt }),
      valid: false,
      attempts: 4,
      remainingErrors: [{ rule: 'THEORY_TOTAL', location: {} }],
      reviewNotes: [],
    },
  });

const pendingTeachingMethod = (trainerId: string, createdAt: Date) =>
  prisma.generation.create({
    data: {
      trainerId,
      kind: 'TEACHING_METHOD',
      settings: { trainingCode: 'DEV', notion: 'La boucle while', durationMin: 30 },
      content: card,
      valid: true,
      attempts: 0,
      remainingErrors: [],
      reviewNotes: [],
      createdAt,
    },
  });

const get = (path: string, headers: Record<string, string> = { origin: webOrigin, cookie }) =>
  fetch(`${url}${path}`, { headers });

const exercise = {
  competencyCode: 'DEV-LOOPS',
  statement: 'Affiche 1 à 5.',
  solution: 'for (let i = 1; i <= 5; i++) console.log(i);',
  solutionStatus: 'TO_VERIFY' as const,
};

/** A card asked with exercises, both solutions to verify. */
const cardWithExercises = async (trainerId: string) =>
  prisma.generation.update({
    where: { id: (await pendingTeachingMethod(trainerId, new Date())).id },
    data: {
      content: {
        ...card,
        exercises: [
          { ...exercise, targetLevel: 0 },
          { ...exercise, bonus: true },
        ],
      },
    },
  });

const setSolution = (
  generationId: string,
  exerciseNumber: number | string,
  solutionStatus: unknown,
  headers: Record<string, string> = { origin: webOrigin, cookie },
) =>
  fetch(`${url}/generations/${generationId}/exercises/${exerciseNumber}/solution-status`, {
    method: 'PUT',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ solutionStatus }),
  });

const solutionStatuses = async (generationId: string) => {
  const { content } = await prisma.generation.findUniqueOrThrow({ where: { id: generationId } });
  return (content as { exercises: { solutionStatus: string }[] }).exercises.map(
    ({ solutionStatus }) => solutionStatus,
  );
};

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
  await prisma.training.create({ data: { code: 'DEV', label: 'Développeur' } });
  await prisma.courseMaterial.create({
    data: {
      id: 'dev-loops',
      trainingCode: 'DEV',
      title: 'Les boucles',
      module: 'Bases',
      currentVersion: 3,
      versions: {
        create: [2, 3].map((version) => ({
          version,
          templateVersion: '1.0',
          contentHash: `hash-${version}`,
        })),
      },
    },
  });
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

  it('refuses a card with a solution to verify (409), and approves it once all are checked', async () => {
    const { id } = await cardWithExercises(aliceId);

    const refused = await approve(id);
    expect(refused.status).toBe(409);
    await expect(refused.json()).resolves.toEqual({
      statusCode: 409,
      errorCode: 'SOLUTIONS_TO_VERIFY',
    });

    expect((await setSolution(id, 1, 'VERIFIED')).status).toBe(204);
    expect((await setSolution(id, 2, 'VERIFIED')).status).toBe(204);
    expect((await approve(id)).status).toBe(200);
  });

  it('leaves a card without exercises as it was', async () => {
    const { id } = await pendingTeachingMethod(aliceId, new Date());

    expect((await approve(id)).status).toBe(200);

    expect((await prisma.generation.findUniqueOrThrow({ where: { id } })).content).toEqual(card);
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

describe('PUT /generations/:generationId/exercises/:exerciseNumber/solution-status', () => {
  it('checks one solution, and unchecks it, while the card waits for validation', async () => {
    const { id } = await cardWithExercises(aliceId);

    expect((await setSolution(id, 2, 'VERIFIED')).status).toBe(204);
    expect(await solutionStatuses(id)).toEqual(['TO_VERIFY', 'VERIFIED']);

    expect((await setSolution(id, 2, 'TO_VERIFY')).status).toBe(204);
    expect(await solutionStatuses(id)).toEqual(['TO_VERIFY', 'TO_VERIFY']);
  });

  it('answers 404 EXERCISE_NOT_FOUND past the last exercise', async () => {
    const { id } = await cardWithExercises(aliceId);

    const response = await setSolution(id, 3, 'VERIFIED');

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      statusCode: 404,
      errorCode: 'EXERCISE_NOT_FOUND',
    });
  });

  it('answers 404 for another trainer’s card and for a plan (A01)', async () => {
    const { id: bobCard } = await cardWithExercises(bobId);
    const { id: plan } = await pendingGeneration(aliceId);

    expect((await setSolution(bobCard, 1, 'VERIFIED')).status).toBe(404);
    expect((await setSolution(plan, 1, 'VERIFIED')).status).toBe(404);
    expect(await solutionStatuses(bobCard)).toEqual(['TO_VERIFY', 'TO_VERIFY']);
  });

  it('answers 409 once the card is approved: it no longer changes', async () => {
    const { id } = await cardWithExercises(aliceId);
    await setSolution(id, 1, 'VERIFIED');
    await setSolution(id, 2, 'VERIFIED');
    await approve(id);

    expect((await setSolution(id, 1, 'TO_VERIFY')).status).toBe(409);
    expect(await solutionStatuses(id)).toEqual(['VERIFIED', 'VERIFIED']);
  });

  it.each([
    ['a position 0', 0, 'VERIFIED'],
    ['a position that is not a number', 'first', 'VERIFIED'],
    ['an unknown status', 1, 'DONE'],
  ])('answers 400 for %s', async (_case, exerciseNumber, solutionStatus) => {
    const { id } = await cardWithExercises(aliceId);

    expect((await setSolution(id, exerciseNumber, solutionStatus)).status).toBe(400);
  });

  it('refuses another origin (403)', async () => {
    const { id } = await cardWithExercises(aliceId);

    const response = await setSolution(id, 1, 'VERIFIED', { origin: 'http://evil.test', cookie });

    expect(response.status).toBe(403);
  });
});

describe('GET /generations', () => {
  it('lists the trainer’s generations, most recent first, without their content', async () => {
    const method = await pendingTeachingMethod(aliceId, new Date('2026-12-02T09:00:00Z'));
    const lessonPlan = await pendingGeneration(aliceId, new Date('2026-12-03T09:00:00Z'));
    const rejected = await pendingGeneration(aliceId, new Date('2026-12-04T09:00:00Z'));
    await prisma.generation.update({
      where: { id: rejected.id },
      data: { status: 'REJECTED', cacheKey: null },
    });
    const ofBob = await pendingGeneration(bobId);

    const response = await get('/generations');

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const list = (await response.json()) as GenerationSummary[];
    const ids = list.map(({ generationId }) => generationId);
    expect(ids).not.toContain(ofBob.id);
    expect(ids).not.toContain(rejected.id);
    expect(ids.indexOf(lessonPlan.id)).toBeLessThan(ids.indexOf(method.id));
    expect(list.find(({ generationId }) => generationId === lessonPlan.id)).toEqual({
      generationId: lessonPlan.id,
      kind: 'LESSON_PLAN',
      status: 'PENDING_VALIDATION',
      trainingCode: 'DEV',
      notion: 'La boucle for',
      groupId: null,
      createdAt: '2026-12-03T09:00:00.000Z',
      validatedAt: null,
      changes: { materials: [], profile: null },
      remainingErrorCount: 1,
    });
  });

  it('answers 401 without a session', async () => {
    expect((await get('/generations', { origin: webOrigin })).status).toBe(401);
  });
});

describe('GET /generations/:generationId', () => {
  it('reads a plan again as it was created, with its status', async () => {
    const { id } = await pendingGeneration(aliceId, new Date('2026-12-05T09:00:00Z'));
    await approve(id);

    const response = await get(`/generations/${id}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const detail = (await response.json()) as GenerationDetail;
    expect(detail).toEqual({
      generationId: id,
      kind: 'LESSON_PLAN',
      status: 'APPROVED',
      trainingCode: 'DEV',
      notion: 'La boucle for',
      groupId: null,
      createdAt: '2026-12-05T09:00:00.000Z',
      validatedAt: detail.validatedAt,
      changes: { materials: [], profile: null },
      lessonPlan: {
        generationId: id,
        proposal: plan,
        settings: planSettings,
        remainingErrors: [{ rule: 'THEORY_TOTAL', location: {} }],
      },
    });
    expect(detail.validatedAt).not.toBeNull();
  });

  it('reads a teaching method again', async () => {
    const { id } = await pendingTeachingMethod(aliceId, new Date('2026-12-06T09:00:00Z'));

    const detail = (await (await get(`/generations/${id}`)).json()) as GenerationDetail;

    expect(detail).toMatchObject({
      kind: 'TEACHING_METHOD',
      notion: 'La boucle while',
      teachingMethod: { generationId: id, proposal: card, remainingErrors: [] },
    });
  });

  it('answers 404 for another trainer’s generation and for one that does not exist', async () => {
    const { id } = await pendingGeneration(bobId);

    expect((await get(`/generations/${id}`)).status).toBe(404);
    expect((await get(`/generations/${crypto.randomUUID()}`)).status).toBe(404);
  });

  it('answers 400 for an id that is not a uuid', async () => {
    expect((await get('/generations/not-a-uuid')).status).toBe(400);
  });
});

describe('what changed since a generation (CA9)', () => {
  it('reports a material and a group profile in a newer version, in the list and in the detail', async () => {
    const group = await prisma.learnerGroup.create({
      data: {
        trainingCode: 'DEV',
        trainerId: aliceId,
        size: 12,
        participation: 'LOW',
        backgrounds: {},
        experience: {},
        softSkills: {},
        sources: {},
        version: 3,
        endDate: new Date('2027-03-01'),
      },
    });
    const cited = await prisma.materialVersion.findFirstOrThrow({
      where: { materialId: 'dev-loops', version: 2 },
    });
    const { id } = await prisma.generation.create({
      data: {
        trainerId: aliceId,
        kind: 'TEACHING_METHOD',
        groupId: group.id,
        groupProfileVersion: 1,
        settings: { trainingCode: 'DEV', notion: 'La boucle while', durationMin: 30 },
        content: card,
        valid: true,
        attempts: 0,
        remainingErrors: [],
        reviewNotes: [],
        materialSources: { create: { materialVersionId: cited.id } },
      },
    });
    const changes = {
      materials: [
        { materialId: 'dev-loops', title: 'Les boucles', citedVersion: 2, currentVersion: 3 },
      ],
      profile: { citedVersion: 1, currentVersion: 3 },
    };

    const list = (await (await get('/generations')).json()) as GenerationSummary[];
    const detail = (await (await get(`/generations/${id}`)).json()) as GenerationDetail;

    expect(list.find(({ generationId }) => generationId === id)?.changes).toEqual(changes);
    expect(detail.changes).toEqual(changes);
  });
});
