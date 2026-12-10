// The route through the real API (guards, pipe, filter), with a temporary database, the fake
// VectorStore and the fake LLM: no network, no cost.
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type { LessonPlanProposal } from '@tandem/schemas';
import { FakeVectorStore, type IndexedSection } from '@tandem/vector-store';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { startTestApp } from '../../testing/test-app.js';
import {
  type LlmProvider,
  LlmProviderError,
  type StructuredOutputRequest,
} from '../application/llm-provider.js';
import { FakeLlmProvider } from '../testing/fake-llm-provider.js';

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

const loopsSection: IndexedSection = {
  materialId: 'dev-loops',
  materialTitle: 'Les boucles',
  version: 1,
  sectionId: 'concept-while-loop',
  sectionTitle: 'La boucle while',
  kind: 'CONCEPT',
  trainingCode: 'DEV',
  module: 'Bases',
  competencyCodes: [],
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  content: 'La boucle while répète son bloc tant que la condition est vraie.',
};

const request = { trainingCode: 'DEV', notion: 'La boucle while', theoryDurationMin: 45 };

let database: TemporaryDatabase;
let prisma: PrismaClient;
let app: INestApplication;
let url: string;
let webOrigin: string;
let cookie: string;
/** The LLM of the current test: the app keeps one provider, which hands each call to it. */
let llm: LlmProvider;
let vectorStore: FakeVectorStore;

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
  const { id: trainerId } = await prisma.trainer.create({
    data: {
      displayName: 'Alice Martin',
      maxTheoryBlockMin: 45,
      dayLengthMin: 420,
      breakEveryMin: 90,
      trainings: { create: [{ trainingCode: 'DEV' }] },
    },
  });

  vectorStore = new FakeVectorStore();
  await vectorStore.indexSections([loopsSection]);

  const llmProvider: LlmProvider = {
    generateObject: <T>(call: StructuredOutputRequest<T>) => llm.generateObject(call),
  };
  ({ app, url, webOrigin } = await startTestApp({ prisma, vectorStore, llmProvider }));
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
    await vectorStore.removeOtherVersions('dev-loops', 0);

    try {
      const response = await post('lesson-plans', request);

      expect(response.status).toBe(422);
      await expect(response.json()).resolves.toEqual({ statusCode: 422, errorCode: 'NO_EXCERPT' });
    } finally {
      // The app keeps this store: the next tests need the section back.
      await vectorStore.indexSections([loopsSection]);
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
