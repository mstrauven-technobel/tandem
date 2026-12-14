// The route through the real API (guards, pipe, filter), with a temporary database, the fake
// VectorStore and the fake LLM: no network, no cost.
import { type INestApplication, Logger } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type { TeachingMethod, TeachingMethodProposal } from '@tandem/schemas';
import { FakeVectorStore } from '@tandem/vector-store';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { CourseMaterialsUnavailableError } from '../../course-materials/application/course-material-search.js';
import { FakeCourseMaterialSearch } from '../../course-materials/testing/fake-course-material-search.js';
import { LearnerGroupsService } from '../../learner-groups/learner-groups.service.js';
import { startTestApp } from '../../testing/test-app.js';
import {
  type LlmProvider,
  LlmProviderError,
  type StructuredOutputRequest,
} from '../application/llm-provider.js';
import { FakeLlmProvider } from '../testing/fake-llm-provider.js';
import { GenerationLock } from './generation-lock.js';

const rolePlay: TeachingMethod = {
  code: 'ROLE_PLAY',
  name: 'Jeu de rôle',
  principle: 'Les apprenants jouent la boucle while.',
  goals: ['INTRODUCE_NOTION'],
  suitedFor: { participation: ['LOW'], groupSize: { min: 5, max: 15 }, heterogeneity: ['LOW'] },
  steps: [{ description: 'Mise en situation', durationMin: 10 }],
  typicalDurationMin: { min: 20, max: 40 },
  materials: [],
  variants: [],
  guidedVersion: { steps: [{ description: 'Mise en situation', durationMin: 10 }], pitfalls: [] },
  source: { reference: 'Référence' },
};

const source = {
  kind: 'MATERIAL' as const,
  materialId: 'dev-loops',
  version: 1,
  sectionId: 'concept-while-loop',
};

const card: TeachingMethodProposal = {
  methodCode: 'ROLE_PLAY',
  title: 'La boucle while en jeu de rôle',
  justification: { text: 'Un groupe peu participatif entre par le concret.', sources: [source] },
  steps: [
    { title: 'Mise en situation', durationMin: 10, instructions: 'Présenter le distributeur.' },
    { title: 'Jeu de rôle', durationMin: 20, instructions: 'Un apprenant joue la condition.' },
  ],
  materials: ['Tableau blanc'],
  variant: 'En binômes.',
  content: [{ title: 'La boucle while', text: 'Elle répète son bloc.', sources: [source] }],
};

const request = { trainingCode: 'DEV', notion: 'La boucle while', durationMin: 30 };

let database: TemporaryDatabase;
let prisma: PrismaClient;
let app: INestApplication;
let url: string;
let webOrigin: string;
let cookie: string;
let trainerId: string;
let materialSearch: FakeCourseMaterialSearch;
/** The LLM of the current test: the app keeps one provider, which hands each call to it. */
let llm: LlmProvider;

const post = (body: unknown) =>
  fetch(`${url}/teaching-methods`, {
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
  await prisma.teachingMethod.create({ data: { code: 'ROLE_PLAY', name: 'Jeu de rôle' } });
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

  const vectorStore = new FakeVectorStore();
  materialSearch = new FakeCourseMaterialSearch([
    {
      trainingCode: 'DEV',
      materialId: 'dev-loops',
      version: 1,
      sectionId: 'concept-while-loop',
      content: 'La boucle while répète son bloc tant que la condition est vraie.',
    },
  ]);
  await vectorStore.replaceTeachingMethods([rolePlay]);

  const llmProvider: LlmProvider = {
    generateObject: <T>(call: StructuredOutputRequest<T>) => llm.generateObject(call),
  };
  ({ app, url, webOrigin } = await startTestApp({
    prisma,
    vectorStore,
    materialSearch,
    llmProvider,
  }));
  const session = await fetch(`${url}/session`, {
    method: 'POST',
    headers: { origin: webOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ trainerId }),
  });
  cookie = (session.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
});

afterAll(async () => {
  await app.close();
  await database.delete();
});

describe('POST /teaching-methods', () => {
  it('answers 201 with the saved card, waiting for validation', async () => {
    llm = new FakeLlmProvider(card);

    const response = await post(request);

    expect(response.status).toBe(201);
    const body = (await response.json()) as { generationId: string };
    expect(body).toEqual({ generationId: body.generationId, proposal: card, remainingErrors: [] });
    // The id of the saved generation: found in the database.
    await expect(
      prisma.generation.findUniqueOrThrow({ where: { id: body.generationId } }),
    ).resolves.toMatchObject({ status: 'PENDING_VALIDATION', kind: 'TEACHING_METHOD' });
  });

  it('refuses exercises without their competency (400), before any call to the LLM', async () => {
    llm = new FakeLlmProvider();

    expect((await post({ ...request, withExercises: true })).status).toBe(400);
  });

  it('refuses a trainer id in the body (400): it comes from the session only', async () => {
    llm = new FakeLlmProvider();

    const response = await post({ ...request, trainerId: 'someone-else' });

    expect(response.status).toBe(400);
  });

  it.each([
    [{ trainingCode: 'NET' }, 403, 'TRAINING_NOT_TAUGHT'],
    [{ groupId: '00000000-0000-4000-8000-000000000000' }, 404, 'GROUP_NOT_FOUND'],
    // The framework of this test database is empty: no competency exists.
    [{ withExercises: true, competencyCode: 'DEV-LOOPS' }, 404, 'COMPETENCY_NOT_FOUND'],
  ])('refuses %o with %i %s', async (change, status, errorCode) => {
    llm = new FakeLlmProvider();

    const response = await post({ ...request, ...change });

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({ statusCode: status, errorCode });
  });

  it.each([
    ['REFUSED', 422],
    ['INVALID_OUTPUT', 502],
    ['UNAVAILABLE', 503],
  ] as const)('turns an LLM %s into %i, with a closed code only', async (code, status) => {
    llm = new FakeLlmProvider(new LlmProviderError(code));

    const response = await post(request);

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({
      statusCode: status,
      errorCode: `LLM_${code}`,
    });
  });

  it('counts in the quota a card created and an LLM failure, never a refusal before the LLM', async () => {
    const recorded = vi.spyOn(app.get(GenerationLock), 'recordGeneration');
    try {
      llm = new FakeLlmProvider();
      expect((await post({ ...request, trainingCode: 'NET' })).status).toBe(403);
      expect(recorded).not.toHaveBeenCalled();

      llm = new FakeLlmProvider(new LlmProviderError('UNAVAILABLE'));
      expect((await post(request)).status).toBe(503);
      expect(recorded).toHaveBeenCalledTimes(1);
      llm = new FakeLlmProvider(card);
      expect((await post(request)).status).toBe(201);
      expect(recorded).toHaveBeenCalledTimes(2);
    } finally {
      recorded.mockRestore();
    }
  });

  it('counts a generation whose save fails after the LLM: a group deleted meanwhile (ADR-0014)', async () => {
    await prisma.competency.create({
      data: { code: 'DEV-ARRAYS', trainingCode: 'DEV', label: 'Tableaux', levelDescriptions: [] },
    });
    const created = await new LearnerGroupsService(prisma).create(trainerId, {
      description: {
        trainingCode: 'DEV',
        size: 12,
        backgrounds: [
          { sector: 'COMMERCE_SALES', count: 7 },
          { sector: 'OTHER', count: 5 },
        ],
        experience: [{ range: '3-5', count: 12 }],
        competencies: [
          { code: 'DEV-ARRAYS', levels: { '0': 6, '1': 3, '2': 1, '3': 0, unknown: 2 } },
        ],
        softSkills: [{ code: 'TEAMWORK', count: 6 }],
        participation: 'LOW',
      },
      endDate: '2027-03-31',
    });
    if (created.status !== 'CREATED') throw new Error(created.status);
    const { groupId } = created.group.profile;
    const fake = new FakeLlmProvider(card);
    // The trainer deletes the group while the LLM answers: the save then fails on its foreign key.
    llm = {
      generateObject: async <T>(call: StructuredOutputRequest<T>) => {
        await prisma.learnerGroup.delete({ where: { id: groupId } });
        return fake.generateObject(call);
      },
    };
    const recorded = vi.spyOn(app.get(GenerationLock), 'recordGeneration');
    try {
      expect((await post({ ...request, groupId })).status).toBe(500);
      // The LLM did answer: the failure came after it, at the save.
      expect(fake.requests).toHaveLength(1);
      expect(recorded).toHaveBeenCalledTimes(1);
    } finally {
      recorded.mockRestore();
    }
  });

  it('answers 503 with a closed code when the course materials cannot be read, then frees the lock', async () => {
    llm = new FakeLlmProvider(card);
    vi.spyOn(materialSearch, 'searchSections').mockRejectedValueOnce(
      new CourseMaterialsUnavailableError({ cause: new TypeError('fetch failed') }),
    );

    const response = await post(request);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      statusCode: 503,
      errorCode: 'COURSE_MATERIALS_UNAVAILABLE',
    });
    expect((await post(request)).status).toBe(201);
  });

  it('frees the lock after an unexpected error (500)', async () => {
    llm = { generateObject: () => Promise.reject(new TypeError('unexpected')) };
    expect((await post(request)).status).toBe(500);

    llm = new FakeLlmProvider(card);
    expect((await post(request)).status).toBe(201);
  });

  it('logs who generated what, never the notion nor the card (A09)', async () => {
    const logged = vi.spyOn(Logger.prototype, 'log');
    try {
      llm = new FakeLlmProvider(card);
      expect((await post(request)).status).toBe(201);

      const lines = logged.mock.calls.map((call) => String(call[0]));
      expect(lines.some((line) => line.startsWith('Teaching method '))).toBe(true);
      for (const line of lines) {
        for (const text of [request.notion, card.title, card.content[0]!.text]) {
          expect(line).not.toContain(text);
        }
      }
    } finally {
      logged.mockRestore();
    }
  });

  it('refuses a second generation of the same trainer while one runs (429)', async () => {
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    let reach!: () => void;
    const reached = new Promise<void>((resolve) => (reach = resolve));
    const fake = new FakeLlmProvider(card, card);
    llm = {
      generateObject: async <T>(call: StructuredOutputRequest<T>) => {
        reach();
        await answered;
        return fake.generateObject(call);
      },
    };

    const first = post(request);
    // The first request holds the lock once it reaches the LLM: no delay to guess.
    await reached;
    const second = await post(request);
    answer();

    expect(second.status).toBe(429);
    await expect(second.json()).resolves.toEqual({
      statusCode: 429,
      errorCode: 'GENERATION_IN_PROGRESS',
    });
    expect((await first).status).toBe(201);
    // Released once the first one is done.
    expect((await post(request)).status).toBe(201);
  });
});
