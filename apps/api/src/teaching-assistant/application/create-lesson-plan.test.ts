// The whole path of a plan with a real SQLite database (ADR-0007), the fake LLM and the fake
// VectorStore: no network, no cost.
import type { PrismaClient } from '@tandem/db';
import type {
  GenerationSource,
  LessonPlanProposal,
  LessonPlanRequest,
  NewLearnerGroup,
} from '@tandem/schemas';
import { FakeVectorStore, type IndexedSection } from '@tandem/vector-store';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CourseMaterialsService } from '../../course-materials/course-materials.service.js';
import { LearnerGroupsService } from '../../learner-groups/learner-groups.service.js';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { TrainersService } from '../../trainers/trainers.service.js';
import { FakeLlmProvider } from '../testing/fake-llm-provider.js';
import { CreateLessonPlan } from './create-lesson-plan.js';
import { GenerateLessonPlan } from './generate-lesson-plan.js';
import { LlmProviderError } from './llm-provider.js';

const section = (version: number, content: string): IndexedSection => ({
  materialId: 'dev-loops',
  materialTitle: 'Les boucles',
  version,
  sectionId: 'concept-while-loop',
  sectionTitle: 'La boucle while',
  kind: 'CONCEPT',
  trainingCode: 'DEV',
  module: 'Bases',
  competencyCodes: ['DEV-LOOPS'],
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  content,
});

const givenSource: GenerationSource = {
  kind: 'MATERIAL',
  materialId: 'dev-loops',
  version: 2,
  sectionId: 'concept-while-loop',
};

/** Valid for one day of 45 minutes of theory, with the preferences of the trainers below. */
const plan = (sources: GenerationSource[] = [givenSource]): LessonPlanProposal => ({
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
          sources,
        },
        { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
        { kind: 'BREAK', title: 'Pause', durationMin: 15 },
        { kind: 'RECAP', title: 'Récap', durationMin: 15, notions: ['boucle while'] },
      ],
    },
  ],
});
const invented = plan([{ ...givenSource, sectionId: 'invented-section' }]);

const request: LessonPlanRequest = {
  trainingCode: 'DEV',
  notion: 'La boucle while',
  theoryDurationMin: 45,
};

const newGroup: NewLearnerGroup = {
  description: {
    trainingCode: 'DEV',
    size: 12,
    backgrounds: [
      { sector: 'COMMERCE_SALES', count: 7 },
      { sector: 'OTHER', count: 5 },
    ],
    experience: [{ range: '3-5', count: 12 }],
    competencies: [{ code: 'DEV-LOOPS', levels: { '0': 6, '1': 3, '2': 1, '3': 0, unknown: 2 } }],
    softSkills: [{ code: 'TEAMWORK', count: 6 }],
    participation: 'LOW',
  },
  endDate: '2027-03-31',
};

let database: TemporaryDatabase;
let prisma: PrismaClient;
let aliceId: string;
let bobId: string;
let vectorStore: FakeVectorStore;

const createTrainer = async (displayName: string): Promise<string> => {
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

const createUseCase = (llm: FakeLlmProvider) =>
  new CreateLessonPlan(
    prisma,
    new TrainersService(prisma),
    new LearnerGroupsService(prisma),
    new CourseMaterialsService(prisma),
    vectorStore,
    new GenerateLessonPlan(llm),
  );

const storedGeneration = (id: string) =>
  prisma.generation.findUniqueOrThrow({
    where: { id },
    include: { materialSources: { include: { materialVersion: true } } },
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
  await prisma.competency.create({
    data: {
      code: 'DEV-LOOPS',
      label: 'Boucles',
      trainingCode: 'DEV',
      levelDescriptions: ['0', '1', '2', '3'],
    },
  });
  await prisma.competency.create({
    data: {
      code: 'NET-ROUTING',
      label: 'Routage',
      trainingCode: 'NET',
      levelDescriptions: ['0', '1', '2', '3'],
    },
  });
  await prisma.courseMaterial.create({
    data: {
      id: 'dev-loops',
      trainingCode: 'DEV',
      title: 'Les boucles',
      module: 'Bases',
      currentVersion: 2,
      versions: {
        create: [1, 2].map((version) => ({
          version,
          templateVersion: '1.0',
          contentHash: `hash-${version}`,
        })),
      },
    },
  });
  aliceId = await createTrainer('Alice Martin');
  bobId = await createTrainer('Bob Durand');
});

afterAll(async () => {
  await database.remove();
});

beforeEach(async () => {
  vectorStore = new FakeVectorStore();
  await vectorStore.indexSections([
    section(1, 'Ancienne version : la boucle while.'),
    section(2, 'La boucle while répète son bloc tant que la condition est vraie.'),
  ]);
});

describe('CreateLessonPlan', () => {
  it('saves a plan waiting for validation, with its settings and the source it cites', async () => {
    const llm = new FakeLlmProvider(plan());

    const result = await createUseCase(llm).execute(aliceId, request);

    if (result.status !== 'CREATED') throw new Error(result.status);
    const settings = {
      dayCount: 1,
      theoryDurationMin: 45,
      dayLengthMin: 420,
      maxTheoryBlockMin: 45,
      breakEveryMin: 90,
      imposedActivities: [],
    };
    expect(result.settings).toEqual(settings);
    const generation = await storedGeneration(result.generationId);
    expect(generation).toMatchObject({
      trainerId: aliceId,
      kind: 'LESSON_PLAN',
      status: 'PENDING_VALIDATION',
      groupId: null,
      valid: true,
      attempts: 0,
      remainingErrors: [],
      settings: { trainingCode: 'DEV', notion: 'La boucle while', ...settings },
      content: plan(),
    });
    expect(generation.materialSources.map((s) => s.materialVersion)).toMatchObject([
      { materialId: 'dev-loops', version: 2 },
    ]);
  });

  it('sends the completed settings and only the current version of a material', async () => {
    const llm = new FakeLlmProvider(plan());

    await createUseCase(llm).execute(aliceId, request);

    const { input } = llm.requests[0]!;
    expect(input).toContain('Nombre de jours : 1');
    expect(input).toContain('tant que la condition est vraie');
    expect(input).not.toContain('Ancienne version');
  });

  it('keeps a source never fixed as a remaining error, not as a source row', async () => {
    const llm = new FakeLlmProvider(invented, invented, invented, invented);

    const result = await createUseCase(llm).execute(aliceId, request);

    if (result.status !== 'CREATED') throw new Error(result.status);
    const generation = await storedGeneration(result.generationId);
    expect(generation).toMatchObject({ valid: false, attempts: 3 });
    expect(generation.remainingErrors).toContainEqual({
      rule: 'UNKNOWN_SOURCE',
      location: { day: 1, block: 1 },
    });
    expect(generation.materialSources).toEqual([]);
  });

  it('links the plan to the group, without the group id in the settings', async () => {
    const created = await new LearnerGroupsService(prisma).create(aliceId, newGroup);
    if (created.status !== 'CREATED') throw new Error(created.status);
    const { groupId } = created.group.profile;
    const llm = new FakeLlmProvider(plan());

    const result = await createUseCase(llm).execute(aliceId, { ...request, groupId });

    if (result.status !== 'CREATED') throw new Error(result.status);
    const generation = await storedGeneration(result.generationId);
    expect(generation).toMatchObject({ groupId, groupProfileVersion: 1 });
    expect(JSON.stringify(generation.settings)).not.toContain(groupId);
    expect(llm.requests[0]!.input).toContain('"participation":"LOW"');
  });

  it.each([
    ['a training the trainer does not teach', { trainingCode: 'NET' }, 'TRAINING_NOT_TAUGHT'],
    ['settings that do not hold together', { maxTheoryBlockMin: 500 }, 'INVALID_SETTINGS'],
  ] as const)('refuses %s without calling the LLM', async (_case, change, status) => {
    const llm = new FakeLlmProvider();

    await expect(createUseCase(llm).execute(aliceId, { ...request, ...change })).resolves.toEqual({
      status,
    });
    expect(llm.requests).toEqual([]);
  });

  it('refuses a group of another training: it describes other learners', async () => {
    const created = await new LearnerGroupsService(prisma).create(aliceId, {
      ...newGroup,
      description: {
        ...newGroup.description,
        trainingCode: 'NET',
        competencies: [{ ...newGroup.description.competencies[0]!, code: 'NET-ROUTING' }],
      },
    });
    if (created.status !== 'CREATED') throw new Error(created.status);
    const llm = new FakeLlmProvider();

    await expect(
      createUseCase(llm).execute(aliceId, { ...request, groupId: created.group.profile.groupId }),
    ).resolves.toEqual({ status: 'GROUP_NOT_FOUND' });
    expect(llm.requests).toEqual([]);
  });

  it("refuses another trainer's group as if it did not exist", async () => {
    const created = await new LearnerGroupsService(prisma).create(bobId, newGroup);
    if (created.status !== 'CREATED') throw new Error(created.status);
    const llm = new FakeLlmProvider();

    await expect(
      createUseCase(llm).execute(aliceId, { ...request, groupId: created.group.profile.groupId }),
    ).resolves.toEqual({ status: 'GROUP_NOT_FOUND' });
    expect(llm.requests).toEqual([]);
  });

  it('does not call the LLM when no section matches the training', async () => {
    vectorStore = new FakeVectorStore();
    const llm = new FakeLlmProvider();

    await expect(createUseCase(llm).execute(aliceId, request)).resolves.toEqual({
      status: 'NO_EXCERPT',
    });
    expect(llm.requests).toEqual([]);
  });

  it('saves nothing when the LLM fails', async () => {
    const before = await prisma.generation.count();
    const llm = new FakeLlmProvider(new LlmProviderError('UNAVAILABLE'));

    await expect(createUseCase(llm).execute(aliceId, request)).rejects.toMatchObject({
      code: 'UNAVAILABLE',
    });
    expect(await prisma.generation.count()).toBe(before);
  });
});
