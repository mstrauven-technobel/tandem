// The whole path of a card with a real SQLite database (ADR-0007), the fake LLM and the fake
// VectorStore: no network, no cost.
import type { PrismaClient } from '@tandem/db';
import type {
  GenerationSource,
  NewLearnerGroup,
  TeachingMethod,
  TeachingMethodProposal,
  TeachingMethodRequest,
} from '@tandem/schemas';
import { FakeVectorStore } from '@tandem/vector-store';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CompetenciesService } from '../../../competencies/competencies.service.js';
import { CourseMaterialsService } from '../../../course-materials/course-materials.service.js';
import {
  FakeCourseMaterialSearch,
  type SearchableSection,
} from '../../../course-materials/testing/fake-course-material-search.js';
import { LearnerGroupsService } from '../../../learner-groups/learner-groups.service.js';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../../testing/temporary-database.js';
import { TrainersService } from '../../../trainers/trainers.service.js';
import { FakeLlmProvider } from '../../testing/fake-llm-provider.js';
import { CreateTeachingMethod } from './create-teaching-method.js';
import { GenerateTeachingMethod } from './generate-teaching-method.js';
import { LlmProviderError } from '../llm-provider.js';

const card = (code: string, name: string): TeachingMethod => ({
  code,
  name,
  principle: `${name} sur la boucle while.`,
  goals: ['INTRODUCE_NOTION'],
  suitedFor: { participation: ['LOW'], groupSize: { min: 5, max: 15 }, heterogeneity: ['LOW'] },
  steps: [{ description: 'Mise en situation', durationMin: 10 }],
  typicalDurationMin: { min: 20, max: 40 },
  materials: [],
  variants: [],
  guidedVersion: { steps: [{ description: 'Mise en situation', durationMin: 10 }], pitfalls: [] },
  source: { reference: 'Référence' },
});

/** The section the MCP server finds: the current version only (it is tested for it). */
const currentSection: SearchableSection = {
  trainingCode: 'DEV',
  materialId: 'dev-loops',
  version: 2,
  sectionId: 'concept-while-loop',
  content: 'La boucle while répète son bloc tant que la condition est vraie.',
};

const materialSource = {
  kind: 'MATERIAL' as const,
  materialId: 'dev-loops',
  version: 2,
  sectionId: 'concept-while-loop',
};
const documentSource = { kind: 'DOCUMENT' as const, documentId: 'doc-loops', page: 3 };

const proposal = (sources: GenerationSource[] = [materialSource]): TeachingMethodProposal => ({
  methodCode: 'ROLE_PLAY',
  title: 'La boucle while en jeu de rôle',
  justification: { text: 'Un groupe peu participatif entre par le concret.', sources },
  steps: [
    { title: 'Mise en situation', durationMin: 10, instructions: 'Présenter le distributeur.' },
    { title: 'Jeu de rôle', durationMin: 20, instructions: 'Un apprenant joue la condition.' },
  ],
  materials: ['Tableau blanc'],
  variant: 'En binômes.',
  content: [{ title: 'La boucle while', text: 'Elle répète son bloc.', sources }],
});
const invented = proposal([{ kind: 'DOCUMENT', documentId: 'invented-doc', page: 12 }]);

const request: TeachingMethodRequest = {
  trainingCode: 'DEV',
  notion: 'La boucle while',
  durationMin: 30,
  withExercises: false,
};

/** An exercise as the LLM answers it: without the status of its solution. */
const exercise = (level: 0 | 1 | 2 | 3 | 'bonus') => ({
  competencyCode: 'DEV-LOOPS',
  ...(level === 'bonus' ? { bonus: true as const } : { targetLevel: level }),
  statement: `Exercice ${level}`,
  solution: 'Corrigé',
});
const withExercises = (...levels: (0 | 1 | 2 | 3 | 'bonus')[]) => ({
  ...proposal(),
  exercises: levels.map(exercise),
});
const exercisesRequest: TeachingMethodRequest = {
  ...request,
  withExercises: true,
  competencyCode: 'DEV-LOOPS',
};

// 12 learners, every total adds up to 12 (as in the learner groups tests).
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
let materialSearch: FakeCourseMaterialSearch;

const createTrainer = async (displayName: string): Promise<string> => {
  const { id } = await prisma.trainer.create({
    data: {
      displayName,
      maxTheoryBlockMin: 45,
      dayLengthMin: 420,
      breakEveryMin: 90,
      trainings: { create: [{ trainingCode: 'DEV' }] },
      methods: { create: [{ methodCode: 'LECTURE', excluded: true }] },
    },
  });
  return id;
};

/** The use case with real services on the temporary database. */
const createUseCase = (llm: FakeLlmProvider) =>
  new CreateTeachingMethod(
    prisma,
    new TrainersService(prisma),
    new LearnerGroupsService(prisma),
    new CourseMaterialsService(prisma, materialSearch),
    new CompetenciesService(prisma),
    vectorStore,
    new GenerateTeachingMethod(llm),
  );

const storedGeneration = (id: string) =>
  prisma.generation.findUniqueOrThrow({
    where: { id },
    include: {
      materialSources: { include: { materialVersion: true } },
      documentSources: true,
    },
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
  await prisma.competency.createMany({
    data: [
      { code: 'DEV-LOOPS', label: 'Boucles' },
      { code: 'DEV-VARIABLES', label: 'Variables' },
    ].map((competency) => ({
      ...competency,
      trainingCode: 'DEV',
      levelDescriptions: ['0', '1', '2', '3'],
    })),
  });
  await prisma.competencyPrerequisite.create({
    data: { competencyCode: 'DEV-LOOPS', prerequisiteCode: 'DEV-VARIABLES' },
  });
  await prisma.teachingMethod.createMany({
    data: [
      { code: 'ROLE_PLAY', name: 'Jeu de rôle' },
      { code: 'LECTURE', name: 'Exposé' },
    ],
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
  await prisma.referenceDocument.createMany({
    data: [
      { id: 'doc-loops', deletedAt: null },
      { id: 'doc-withdrawn', deletedAt: new Date() },
    ].map(({ id, deletedAt }) => ({
      id,
      trainingCode: 'DEV',
      title: id,
      fingerprint: id,
      pageCount: 5,
      flaggedPages: [],
      owner: 'TECHNOBEL',
      confidentiality: 'INTERNAL' as const,
      deletedAt,
    })),
  });
  aliceId = await createTrainer('Alice Martin');
  bobId = await createTrainer('Bob Durand');
});

afterAll(async () => {
  await database.remove();
});

beforeEach(async () => {
  materialSearch = new FakeCourseMaterialSearch([currentSection]);
  vectorStore = new FakeVectorStore();
  await vectorStore.replaceTeachingMethods([
    card('ROLE_PLAY', 'Jeu de rôle'),
    card('LECTURE', 'Exposé'),
  ]);
  await vectorStore.indexReferenceChunks([
    {
      documentId: 'doc-loops',
      documentTitle: 'Boucles',
      page: 3,
      index: 0,
      flagged: false,
      trainingCode: 'DEV',
      owner: 'TECHNOBEL',
      confidentiality: 'INTERNAL',
      content: 'Une boucle while teste sa condition avant chaque tour.',
    },
  ]);
});

describe('CreateTeachingMethod', () => {
  it('saves a card waiting for validation, with the source it cites', async () => {
    const llm = new FakeLlmProvider(proposal());

    const result = await createUseCase(llm).execute(aliceId, request);

    if (result.status !== 'CREATED') throw new Error(result.status);
    const generation = await storedGeneration(result.generationId);
    expect(generation).toMatchObject({
      trainerId: aliceId,
      kind: 'TEACHING_METHOD',
      status: 'PENDING_VALIDATION',
      groupId: null,
      valid: true,
      attempts: 0,
      remainingErrors: [],
      reviewNotes: [],
      content: proposal(),
    });
    expect(generation.materialSources.map((s) => s.materialVersion)).toMatchObject([
      { materialId: 'dev-loops', version: 2 },
    ]);
  });

  it('sends the sections found and never an excluded method', async () => {
    const llm = new FakeLlmProvider(proposal());

    await createUseCase(llm).execute(aliceId, request);

    const { input } = llm.requests[0]!;
    expect(input).toContain('tant que la condition est vraie');
    expect(input).not.toContain('<document source="LECTURE">');
  });

  it('saves the corrected card when an invented source is fixed', async () => {
    const llm = new FakeLlmProvider(invented, proposal());

    const result = await createUseCase(llm).execute(aliceId, request);

    if (result.status !== 'CREATED') throw new Error(result.status);
    expect(await storedGeneration(result.generationId)).toMatchObject({
      valid: true,
      attempts: 1,
    });
  });

  it('keeps a source never fixed as a remaining error, not as a source row', async () => {
    const llm = new FakeLlmProvider(invented, invented, invented, invented);

    const result = await createUseCase(llm).execute(aliceId, request);

    if (result.status !== 'CREATED') throw new Error(result.status);
    const generation = await storedGeneration(result.generationId);
    expect(generation).toMatchObject({ valid: false, attempts: 3 });
    expect(generation.remainingErrors).toContainEqual({
      rule: 'UNKNOWN_SOURCE',
      location: { section: 1 },
    });
    expect(generation.documentSources).toEqual([]);
  });

  it('adds the chosen document to the excerpts and saves its page as a source', async () => {
    const llm = new FakeLlmProvider(proposal([materialSource, documentSource]));

    const result = await createUseCase(llm).execute(aliceId, {
      ...request,
      referenceDocumentId: 'doc-loops',
    });

    if (result.status !== 'CREATED') throw new Error(result.status);
    expect(llm.requests[0]!.input).toContain('teste sa condition avant chaque tour');
    expect((await storedGeneration(result.generationId)).documentSources).toMatchObject([
      { referenceDocumentId: 'doc-loops', page: 3 },
    ]);
  });

  it('links the generation to the group and the profile version it was built from', async () => {
    const groups = new LearnerGroupsService(prisma);
    const created = await groups.create(aliceId, newGroup);
    if (created.status !== 'CREATED') throw new Error(created.status);
    const { groupId } = created.group.profile;
    const llm = new FakeLlmProvider(proposal());

    const result = await createUseCase(llm).execute(aliceId, { ...request, groupId });

    if (result.status !== 'CREATED') throw new Error(result.status);
    expect(await storedGeneration(result.generationId)).toMatchObject({
      groupId,
      groupProfileVersion: 1,
    });
    expect(llm.requests[0]!.input).toContain('"participation":"LOW"');
  });

  it('sends no prerequisite gap without a group', async () => {
    const llm = new FakeLlmProvider(proposal());

    await createUseCase(llm).execute(aliceId, request);

    expect(llm.requests[0]!.input).toContain('# Écarts de prérequis\nAucun écart détecté.');
  });

  it('sends the prerequisite gaps of the group to the LLM (CA8, ADR-0011)', async () => {
    const groups = new LearnerGroupsService(prisma);
    const created = await groups.create(aliceId, {
      ...newGroup,
      description: {
        ...newGroup.description,
        competencies: [
          ...newGroup.description.competencies,
          { code: 'DEV-VARIABLES', levels: { '0': 1, '1': 3, '2': 5, '3': 2, unknown: 1 } },
        ],
      },
    });
    if (created.status !== 'CREATED') throw new Error(created.status);
    const llm = new FakeLlmProvider(proposal());

    await createUseCase(llm).execute(aliceId, {
      ...request,
      groupId: created.group.profile.groupId,
    });

    expect(llm.requests[0]!.input).toContain(
      "- 4 apprenant(s) n'ont pas le prérequis DEV-VARIABLES ; niveau inconnu pour 1 apprenant(s)",
    );
  });

  it('stores the settings without the group id, so the purge of the group cuts every link', async () => {
    const groups = new LearnerGroupsService(prisma);
    const created = await groups.create(aliceId, newGroup);
    if (created.status !== 'CREATED') throw new Error(created.status);
    const { groupId } = created.group.profile;

    const result = await createUseCase(new FakeLlmProvider(proposal())).execute(aliceId, {
      ...request,
      groupId,
    });

    if (result.status !== 'CREATED') throw new Error(result.status);
    const { settings } = await prisma.generation.findUniqueOrThrow({
      where: { id: result.generationId },
      select: { settings: true },
    });
    expect(settings).not.toHaveProperty('groupId');
    expect(JSON.stringify(settings)).not.toContain(groupId);
  });

  it('asks for the levels of the group and saves the exercises with solutions to verify', async () => {
    const created = await new LearnerGroupsService(prisma).create(aliceId, newGroup);
    if (created.status !== 'CREATED') throw new Error(created.status);
    // DEV-LOOPS: 6 learners at level 0, 3 at 1, 1 at 2, none at 3.
    const llm = new FakeLlmProvider(withExercises(0, 1, 2, 'bonus'));

    const result = await createUseCase(llm).execute(aliceId, {
      ...exercisesRequest,
      groupId: created.group.profile.groupId,
    });

    if (result.status !== 'CREATED') throw new Error(result.status);
    expect(llm.requests[0]!.input).toContain(
      '# Exercices\nSujet : la notion de la fiche\nCompétence : DEV-LOOPS\nNiveaux à couvrir : 0, 1, 2, et un exercice bonus',
    );
    const { content, valid, settings } = await storedGeneration(result.generationId);
    expect(valid).toBe(true);
    expect(content).toMatchObject({
      exercises: [0, 1, 2, 'bonus'].map(() => ({ solutionStatus: 'TO_VERIFY' })),
    });
    expect(settings).toMatchObject({ withExercises: true, competencyCode: 'DEV-LOOPS' });
  });

  it('corrects a missing level in the loop, from 0 to 3 without a group', async () => {
    const llm = new FakeLlmProvider(
      withExercises(0, 1, 2, 'bonus'),
      withExercises(0, 1, 2, 3, 'bonus'),
    );

    const result = await createUseCase(llm).execute(aliceId, exercisesRequest);

    if (result.status !== 'CREATED') throw new Error(result.status);
    expect(llm.requests[1]!.input).toContain(
      'EXERCISE_LEVEL_MISSING : No exercise on DEV-LOOPS targets level 3',
    );
    expect(await storedGeneration(result.generationId)).toMatchObject({
      valid: true,
      attempts: 1,
    });
  });

  it('keeps no exercise the trainer did not ask for: the answer is refused', async () => {
    const llm = new FakeLlmProvider(withExercises(0, 'bonus'));

    await expect(createUseCase(llm).execute(aliceId, request)).rejects.toMatchObject({
      code: 'INVALID_OUTPUT',
    });
  });

  it.each([
    ['a training the trainer does not teach', { trainingCode: 'NET' }, 'TRAINING_NOT_TAUGHT'],
    ['a withdrawn document', { referenceDocumentId: 'doc-withdrawn' }, 'DOCUMENT_NOT_FOUND'],
    [
      'exercises on a competency out of the framework',
      { withExercises: true, competencyCode: 'DEV-ARRAYS' },
      'COMPETENCY_NOT_FOUND',
    ],
  ] as const)('refuses %s without calling the LLM', async (_case, change, status) => {
    const llm = new FakeLlmProvider();

    await expect(createUseCase(llm).execute(aliceId, { ...request, ...change })).resolves.toEqual({
      status,
    });
    expect(llm.requests).toEqual([]);
  });

  it('refuses a group of another training: it describes other learners', async () => {
    await prisma.competency.create({
      data: {
        code: 'NET-ROUTING',
        label: 'Routage',
        trainingCode: 'NET',
        levelDescriptions: ['0', '1', '2', '3'],
      },
    });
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

  it.each([
    ['of another training', 'doc-net'],
    ['that does not exist', 'doc-unknown'],
  ])('refuses a document %s as not found, without calling the LLM', async (_case, documentId) => {
    await prisma.referenceDocument.upsert({
      where: { id: 'doc-net' },
      update: {},
      create: {
        id: 'doc-net',
        trainingCode: 'NET',
        title: 'doc-net',
        fingerprint: 'doc-net',
        pageCount: 5,
        flaggedPages: [],
        owner: 'TECHNOBEL',
        confidentiality: 'INTERNAL',
      },
    });
    const llm = new FakeLlmProvider();

    await expect(
      createUseCase(llm).execute(aliceId, { ...request, referenceDocumentId: documentId }),
    ).resolves.toEqual({ status: 'DOCUMENT_NOT_FOUND' });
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

  it('does not call the LLM when no excerpt matches the training', async () => {
    materialSearch = new FakeCourseMaterialSearch([]);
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
