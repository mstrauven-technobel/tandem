// The route /competencies through the real AppModule, its guards and a real SQLite database
// (ADR-0007), on a free port of 127.0.0.1 (testing/test-app.ts).
import type { INestApplication } from '@nestjs/common';
import type { Competency } from '@tandem/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTemporaryDatabase, type TemporaryDatabase } from '../testing/temporary-database.js';
import { startTestApp } from '../testing/test-app.js';

let database: TemporaryDatabase;
let app: INestApplication;
let url: string;
let webOrigin: string;
let cookie: string;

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
    data: ['DEV-VARIABLES', 'DEV-CONDITIONS', 'DEV-LOOPS', 'NET-VLAN'].map((code) => ({
      code,
      trainingCode: code.split('-')[0]!,
      label: `Label of ${code}`,
      levelDescriptions: ['none', 'basics', 'autonomous', 'mastery'],
    })),
  });
  await prisma.competencyPrerequisite.createMany({
    data: [
      { competencyCode: 'DEV-LOOPS', prerequisiteCode: 'DEV-VARIABLES' },
      { competencyCode: 'DEV-LOOPS', prerequisiteCode: 'DEV-CONDITIONS' },
    ],
  });
  const { id } = await prisma.trainer.create({
    data: {
      displayName: 'Alice Martin',
      maxTheoryBlockMin: 45,
      dayLengthMin: 420,
      breakEveryMin: 90,
      trainings: { create: [{ trainingCode: 'DEV' }] },
    },
  });

  ({ app, url, webOrigin } = await startTestApp({ prisma }));
  const response = await fetch(`${url}/session`, {
    method: 'POST',
    headers: { origin: webOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ trainerId: id }),
  });
  cookie = (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
});

afterAll(async () => {
  await app.close();
  await database.delete();
});

const get = (query: string, withSession = true) =>
  fetch(`${url}/competencies${query}`, { headers: withSession ? { cookie } : {} });

describe('GET /competencies', () => {
  it('returns the framework of a training the trainer teaches, with direct prerequisites', async () => {
    const response = await get('?trainingCode=DEV');

    expect(response.status).toBe(200);
    expect((await response.json()) as Competency[]).toEqual([
      {
        code: 'DEV-CONDITIONS',
        trainingCode: 'DEV',
        label: 'Label of DEV-CONDITIONS',
        levelDescriptions: ['none', 'basics', 'autonomous', 'mastery'],
        prerequisites: [],
      },
      {
        code: 'DEV-LOOPS',
        trainingCode: 'DEV',
        label: 'Label of DEV-LOOPS',
        levelDescriptions: ['none', 'basics', 'autonomous', 'mastery'],
        prerequisites: ['DEV-CONDITIONS', 'DEV-VARIABLES'],
      },
      {
        code: 'DEV-VARIABLES',
        trainingCode: 'DEV',
        label: 'Label of DEV-VARIABLES',
        levelDescriptions: ['none', 'basics', 'autonomous', 'mastery'],
        prerequisites: [],
      },
    ]);
  });

  it('refuses a training the trainer does not teach', async () => {
    const response = await get('?trainingCode=NET');

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ errorCode: 'TRAINING_NOT_TAUGHT' });
  });

  it.each(['', '?trainingCode=XYZ'])(
    'refuses a missing or unknown training (%s)',
    async (query) => {
      expect((await get(query)).status).toBe(400);
    },
  );

  it('needs a session', async () => {
    expect((await get('?trainingCode=DEV', false)).status).toBe(401);
  });
});
