// The route through the real API (guards, pipe, filter), with a temporary database, the fake
// VectorStore and the fake LLM: no network, no cost.
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type { LessonPlanProposal } from '@tandem/schemas';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { CourseMaterialsUnavailableError } from '../../course-materials/application/course-material-search.js';
import {
  FakeCourseMaterialSearch,
  type SearchableSection,
} from '../../course-materials/testing/fake-course-material-search.js';
import { startTestApp } from '../../testing/test-app.js';
import {
  type LlmProvider,
  LlmProviderError,
  type StructuredOutputRequest,
} from '../application/llm-provider.js';
import { FakeLlmProvider } from '../testing/fake-llm-provider.js';
import { GenerationLock, MAX_GENERATIONS_PER_TRAINER_PER_HOUR } from './generation-lock.js';

const plan: LessonPlanProposal = {
  storyline: {
    context: 'Les apprenants programment le distributeur de billets d’une banque.',
    hooks: [{ day: 1, sequence: 1, text: 'Le distributeur rend la monnaie.' }],
  },
  days: [
    {
      day: 1,
      blocks: [
        {
          kind: 'THEORY',
          title: 'La boucle while',
          durationMin: 45,
          notions: ['boucle while'],
          sources: [
            {
              kind: 'MATERIAL',
              materialId: 'dev-loops',
              version: 1,
              sectionId: 'concept-while-loop',
            },
          ],
        },
        { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
        { kind: 'BREAK', title: 'Pause', durationMin: 15 },
        { kind: 'RECAP', title: 'Récap', durationMin: 15, notions: ['boucle while'] },
      ],
    },
  ],
};

const loopsSection: SearchableSection = {
  trainingCode: 'DEV',
  materialId: 'dev-loops',
  version: 1,
  sectionId: 'concept-while-loop',
  content: 'La boucle while répète son bloc tant que la condition est vraie.',
};

const request = { trainingCode: 'DEV', notion: 'La boucle while', theoryDurationMin: 45 };

let database: TemporaryDatabase;
let prisma: PrismaClient;
let app: INestApplication;
let url: string;
let webOrigin: string;
let cookie: string;
let trainerId: string;
/** The LLM of the current test: the app keeps one provider, which hands each call to it. */
let llm: LlmProvider;
/** The app keeps one search: a test changes what it finds with `replace`. */
const materialSearch = new FakeCourseMaterialSearch([loopsSection]);

const post = (path: string, body: unknown) =>
  fetch(`${url}/${path}`, {
    method: 'POST',
    headers: { origin: webOrigin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  database = createTemporaryDatabase();
  ({ prisma } = database);
  await prisma.training.createMany({
    data: [
      { code: 'DEV', label: 'Développeur' },
      { code: 'NET', label: 'Réseaux' },
    ],
  });
  await prisma.courseMaterial.create({
    data: {
      id: 'dev-loops',
      trainingCode: 'DEV',
      title: 'Les boucles',
      module: 'Bases',
      currentVersion: 1,
      versions: { create: [{ version: 1, templateVersion: '1.0', contentHash: 'hash' }] },
    },
  });
  ({ id: trainerId } = await prisma.trainer.create({
    data: {
      displayName: 'Alice Martin',
      maxTheoryBlockMin: 45,
      dayLengthMin: 420,
      breakEveryMin: 90,
      trainings: { create: [{ trainingCode: 'DEV' }] },
    },
  }));

  const llmProvider: LlmProvider = {
    generateObject: <T>(call: StructuredOutputRequest<T>) => llm.generateObject(call),
  };
  ({ app, url, webOrigin } = await startTestApp({ prisma, materialSearch, llmProvider }));
  const session = await fetch(`${url}/session`, {
    method: 'POST',
    headers: { origin: webOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ trainerId }),
  });
  cookie = (session.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
});

afterAll(async () => {
  await app.close();
  await database.remove();
});

describe('POST /lesson-plans', () => {
  it('answers 201 with the saved plan and the settings applied (CA3)', async () => {
    llm = new FakeLlmProvider(plan);

    const response = await post('lesson-plans', request);

    expect(response.status).toBe(201);
    const body = (await response.json()) as { generationId: string };
    expect(body).toEqual({
      generationId: body.generationId,
      proposal: plan,
      settings: {
        dayCount: 1,
        theoryDurationMin: 45,
        dayLengthMin: 420,
        maxTheoryBlockMin: 45,
        breakEveryMin: 90,
        imposedActivities: [],
      },
      remainingErrors: [],
    });
    await expect(
      prisma.generation.findUniqueOrThrow({ where: { id: body.generationId } }),
    ).resolves.toMatchObject({ status: 'PENDING_VALIDATION', kind: 'LESSON_PLAN' });
  });

  it.each([
    ['a trainer id in the body', { trainerId: 'someone-else' }],
    ['more days than the maximum', { dayCount: 6 }],
  ])('refuses %s in the pipe (400)', async (_case, change) => {
    llm = new FakeLlmProvider();

    const response = await post('lesson-plans', { ...request, ...change });

    expect(response.status).toBe(400);
  });

  it.each([
    [{ maxTheoryBlockMin: 500 }, 400, 'INVALID_SETTINGS'],
    [{ theoryDurationMin: 100_000 }, 400, 'INVALID_SETTINGS'],
    [{ trainingCode: 'NET' }, 403, 'TRAINING_NOT_TAUGHT'],
    [{ groupId: '00000000-0000-4000-8000-000000000000' }, 404, 'GROUP_NOT_FOUND'],
  ])('refuses %o with %i %s', async (change, status, errorCode) => {
    llm = new FakeLlmProvider();

    const response = await post('lesson-plans', { ...request, ...change });

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({ statusCode: status, errorCode });
  });

  it('answers 422 when the training has no section, without calling the LLM', async () => {
    llm = new FakeLlmProvider();
    materialSearch.replace([]);

    try {
      const response = await post('lesson-plans', request);

      expect(response.status).toBe(422);
      await expect(response.json()).resolves.toEqual({ statusCode: 422, errorCode: 'NO_EXCERPT' });
    } finally {
      // The next tests need the section back.
      materialSearch.replace([loopsSection]);
    }
  });

  it('answers 503 with a closed code when the course materials cannot be read', async () => {
    llm = new FakeLlmProvider();
    vi.spyOn(materialSearch, 'searchSections').mockRejectedValueOnce(
      new CourseMaterialsUnavailableError({ cause: new TypeError('fetch failed') }),
    );

    const response = await post('lesson-plans', request);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      statusCode: 503,
      errorCode: 'COURSE_MATERIALS_UNAVAILABLE',
    });
  });

  it('counts in the quota a plan created and an LLM failure, never a refusal before the LLM', async () => {
    const recorded = vi.spyOn(app.get(GenerationLock), 'recordGeneration');
    vi.spyOn(materialSearch, 'searchSections').mockRejectedValueOnce(
      new CourseMaterialsUnavailableError(),
    );
    try {
      llm = new FakeLlmProvider();
      expect((await post('lesson-plans', request)).status).toBe(503);
      expect((await post('lesson-plans', { ...request, trainingCode: 'NET' })).status).toBe(403);
      expect(recorded).not.toHaveBeenCalled();

      llm = new FakeLlmProvider(new LlmProviderError('UNAVAILABLE'));
      expect((await post('lesson-plans', request)).status).toBe(503);
      expect(recorded).toHaveBeenCalledTimes(1);
      llm = new FakeLlmProvider(plan);
      expect((await post('lesson-plans', request)).status).toBe(201);
      expect(recorded).toHaveBeenCalledTimes(2);
      expect(recorded).toHaveBeenCalledWith(trainerId);
    } finally {
      recorded.mockRestore();
    }
  });

  it('turns an LLM failure into a closed code only', async () => {
    llm = new FakeLlmProvider(new LlmProviderError('UNAVAILABLE'));

    const response = await post('lesson-plans', request);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      statusCode: 503,
      errorCode: 'LLM_UNAVAILABLE',
    });
  });

  it('frees the lock after an unexpected error (500)', async () => {
    llm = { generateObject: () => Promise.reject(new TypeError('unexpected')) };
    expect((await post('lesson-plans', request)).status).toBe(500);

    llm = new FakeLlmProvider(plan);
    expect((await post('lesson-plans', request)).status).toBe(201);
  });

  it('refuses a teaching method card while a plan of the same trainer runs (429)', async () => {
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    let reach!: () => void;
    const reached = new Promise<void>((resolve) => (reach = resolve));
    const fake = new FakeLlmProvider(plan);
    llm = {
      generateObject: async <T>(call: StructuredOutputRequest<T>) => {
        reach();
        await answered;
        return fake.generateObject(call);
      },
    };

    const first = post('lesson-plans', request);
    await reached;
    // One lock for every kind of generation: a card waits for the plan.
    const second = await post('teaching-methods', {
      trainingCode: 'DEV',
      notion: 'La boucle while',
      durationMin: 30,
    });
    answer();

    expect(second.status).toBe(429);
    await expect(second.json()).resolves.toEqual({
      statusCode: 429,
      errorCode: 'GENERATION_IN_PROGRESS',
    });
    expect((await first).status).toBe(201);
  });
});

describe('PUT /lesson-plans/:generationId/content', () => {
  const put = (generationId: string, body: unknown, headers = { origin: webOrigin, cookie }) =>
    fetch(`${url}/lesson-plans/${generationId}/content`, {
      method: 'PUT',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  /** A plan generated by the fake LLM, waiting for validation. */
  const generatedPlan = async () => {
    llm = new FakeLlmProvider(plan);
    const { generationId } = (await (await post('lesson-plans', request)).json()) as {
      generationId: string;
    };
    return generationId;
  };
  /** The plan with its theory block retitled and lengthened to `durationMin`. */
  const edited = (durationMin: number): LessonPlanProposal => {
    const copy = structuredClone(plan);
    copy.storyline.context = 'Les apprenants programment la caisse d’une épicerie.';
    copy.days[0]!.blocks[0]!.title = 'La boucle while, pas à pas';
    copy.days[0]!.blocks[0]!.durationMin = durationMin;
    return copy;
  };

  it('saves the edited texts and durations, and computes the remaining errors again', async () => {
    const generationId = await generatedPlan();

    const response = await put(generationId, edited(60));

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = (await response.json()) as { remainingErrors: { rule: string }[] };
    expect(body).toMatchObject({
      generationId,
      proposal: edited(60),
      settings: { theoryDurationMin: 45 },
    });
    // 60 min of theory for 45 asked, in a block of at most 45 min.
    expect(body.remainingErrors.map(({ rule }) => rule).sort()).toEqual([
      'THEORY_BLOCK_TOO_LONG',
      'THEORY_TOTAL',
    ]);
    await expect(
      prisma.generation.findUniqueOrThrow({ where: { id: generationId } }),
    ).resolves.toMatchObject({
      content: edited(60),
      valid: false,
      status: 'PENDING_VALIDATION',
    });
  });

  it('clears the errors an edit fixes', async () => {
    const generationId = await generatedPlan();
    await put(generationId, edited(60));

    const response = await put(generationId, edited(45));

    await expect(response.json()).resolves.toMatchObject({ remainingErrors: [] });
    await expect(
      prisma.generation.findUniqueOrThrow({ where: { id: generationId } }),
    ).resolves.toMatchObject({
      valid: true,
    });
  });

  it('answers 422 FRAME_CHANGED when a block is removed, and keeps the plan', async () => {
    const generationId = await generatedPlan();
    const shorter = structuredClone(plan);
    shorter.days[0]!.blocks.pop();

    const response = await put(generationId, shorter);

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({ errorCode: 'FRAME_CHANGED' });
    await expect(
      prisma.generation.findUniqueOrThrow({ where: { id: generationId } }),
    ).resolves.toMatchObject({
      content: plan,
    });
  });

  it('answers 409 GENERATION_NOT_PENDING once the plan is approved', async () => {
    const generationId = await generatedPlan();
    await fetch(`${url}/generations/${generationId}/approve`, {
      method: 'POST',
      headers: { origin: webOrigin, cookie },
    });

    const response = await put(generationId, edited(45));

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ errorCode: 'GENERATION_NOT_PENDING' });
  });

  it('answers 404 for a plan that does not exist, or is not the trainer’s (A01)', async () => {
    const { id: bobId } = await prisma.trainer.create({
      data: {
        displayName: 'Bob Durand',
        maxTheoryBlockMin: 45,
        dayLengthMin: 420,
        breakEveryMin: 90,
      },
    });
    const { id: bobsPlan } = await prisma.generation.create({
      data: {
        trainerId: bobId,
        kind: 'LESSON_PLAN',
        settings: {},
        content: plan,
        valid: true,
        attempts: 0,
        remainingErrors: [],
        reviewNotes: [],
      },
    });

    expect((await put(crypto.randomUUID(), plan)).status).toBe(404);
    expect((await put(bobsPlan, edited(45))).status).toBe(404);
    await expect(
      prisma.generation.findUniqueOrThrow({ where: { id: bobsPlan } }),
    ).resolves.toMatchObject({
      content: plan,
    });
  });

  it('answers 400 for a body that is not a plan, and keeps the plan', async () => {
    const generationId = await generatedPlan();

    expect((await put(generationId, { ...plan, extra: true })).status).toBe(400);
    expect((await put(generationId, { storyline: plan.storyline })).status).toBe(400);
    await expect(
      prisma.generation.findUniqueOrThrow({ where: { id: generationId } }),
    ).resolves.toMatchObject({
      content: plan,
    });
  });

  it('refuses another origin (403)', async () => {
    const generationId = await generatedPlan();

    expect(
      (await put(generationId, edited(45), { origin: 'http://evil.test', cookie })).status,
    ).toBe(403);
  });
});

describe('quota of generations (ADR-0014)', () => {
  it('grants the last generation of the quota, then refuses a plan and a card (429)', async () => {
    // A trainer of their own: the tests above already generated for Alice.
    const { id: bobId } = await prisma.trainer.create({
      data: {
        displayName: 'Bob Durand',
        maxTheoryBlockMin: 45,
        dayLengthMin: 420,
        breakEveryMin: 90,
        trainings: { create: [{ trainingCode: 'DEV' }] },
      },
    });
    const session = await fetch(`${url}/session`, {
      method: 'POST',
      headers: { origin: webOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ trainerId: bobId }),
    });
    const bobCookie = (session.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const postAsBob = (path: string, body: unknown) =>
      fetch(`${url}/${path}`, {
        method: 'POST',
        headers: { origin: webOrigin, cookie: bobCookie, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const lock = app.get(GenerationLock);
    for (let i = 0; i < MAX_GENERATIONS_PER_TRAINER_PER_HOUR - 1; i += 1)
      lock.recordGeneration(bobId);

    llm = new FakeLlmProvider(plan);
    expect((await postAsBob('lesson-plans', request)).status).toBe(201);

    llm = new FakeLlmProvider();
    const planResponse = await postAsBob('lesson-plans', request);
    // One quota for every kind of generation.
    const cardResponse = await postAsBob('teaching-methods', {
      trainingCode: 'DEV',
      notion: 'La boucle while',
      durationMin: 30,
    });
    for (const response of [planResponse, cardResponse]) {
      expect(response.status).toBe(429);
      await expect(response.json()).resolves.toEqual({
        statusCode: 429,
        errorCode: 'GENERATION_QUOTA_REACHED',
      });
    }
  });
});
