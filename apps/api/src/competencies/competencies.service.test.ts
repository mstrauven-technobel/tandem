import type { PrismaClient } from '@tandem/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTemporaryDatabase, type TemporaryDatabase } from '../testing/temporary-database.js';
import { CompetenciesService } from './competencies.service.js';

let database: TemporaryDatabase;
let prisma: PrismaClient;

beforeAll(async () => {
  database = createTemporaryDatabase();
  ({ prisma } = database);
  await prisma.training.create({ data: { code: 'DEV', label: 'Développeur' } });
  await prisma.competency.createMany({
    data: ['DEV-VARIABLES', 'DEV-CONDITIONS', 'DEV-LOOPS', 'DEV-FUNCTIONS'].map((code) => ({
      code,
      trainingCode: 'DEV',
      label: code,
      levelDescriptions: ['0', '1', '2', '3'],
    })),
  });
  await prisma.competencyPrerequisite.createMany({
    data: [
      { competencyCode: 'DEV-LOOPS', prerequisiteCode: 'DEV-VARIABLES' },
      { competencyCode: 'DEV-LOOPS', prerequisiteCode: 'DEV-CONDITIONS' },
      { competencyCode: 'DEV-FUNCTIONS', prerequisiteCode: 'DEV-LOOPS' },
    ],
  });
});

afterAll(async () => {
  await database.remove();
});

describe('CompetenciesService.findPrerequisitePairs', () => {
  it('returns what the given competencies require, and only that', async () => {
    const pairs = await new CompetenciesService(prisma).findPrerequisitePairs(['DEV-LOOPS']);

    expect(pairs).toEqual([
      { competencyCode: 'DEV-LOOPS', prerequisiteCode: 'DEV-CONDITIONS' },
      { competencyCode: 'DEV-LOOPS', prerequisiteCode: 'DEV-VARIABLES' },
    ]);
  });

  it('returns nothing for no competency', async () => {
    expect(await new CompetenciesService(prisma).findPrerequisitePairs([])).toEqual([]);
  });
});
