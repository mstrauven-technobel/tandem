// The purge of the groups past their retention (recap, data preservation rules), on a real SQLite
// database (ADR-0007): the exact day, then the run at start-up of the API.
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTemporaryDatabase, type TemporaryDatabase } from '../testing/temporary-database.js';
import { startTestApp } from '../testing/test-app.js';
import { LearnerGroupsService } from './learner-groups.service.js';

let database: TemporaryDatabase;
let prisma: PrismaClient;
let trainerId: string;

beforeAll(async () => {
  database = createTemporaryDatabase();
  ({ prisma } = database);
  await prisma.training.create({ data: { code: 'DEV', label: 'Développeur' } });
  ({ id: trainerId } = await prisma.trainer.create({
    data: {
      displayName: 'Alice Martin',
      maxTheoryBlockMin: 45,
      dayLengthMin: 420,
      breakEveryMin: 90,
    },
  }));
});

afterAll(() => database.delete());

/** A group whose session ends on this day, written straight to the database. */
const createGroupEndingOn = async (endDate: string): Promise<string> => {
  const { id } = await prisma.learnerGroup.create({
    data: {
      trainerId,
      trainingCode: 'DEV',
      size: 12,
      participation: 'LOW',
      backgrounds: [{ sector: 'OTHER', count: 12 }],
      experience: [{ range: '3-5', count: 12 }],
      softSkills: [],
      sources: ['TRAINER'],
      endDate: new Date(`${endDate}T00:00:00.000Z`),
    },
  });
  return id;
};

const remainingIds = async (ids: string[]): Promise<string[]> =>
  (await prisma.learnerGroup.findMany({ where: { id: { in: ids } }, select: { id: true } })).map(
    ({ id }) => id,
  );

describe('LearnerGroupsService.deleteExpired', () => {
  it('deletes a group the day after the end of its session plus 3 months, not before', async () => {
    const today = '2027-07-01';
    const expired = await createGroupEndingOn('2027-03-31'); // kept until 2027-06-30
    const lastDayKept = await createGroupEndingOn('2027-04-01'); // kept until 2027-07-01
    const ended = await createGroupEndingOn('2027-06-30');
    const running = await createGroupEndingOn('2027-12-31');

    const count = await new LearnerGroupsService(prisma).deleteExpired(today);

    expect(count).toBe(1);
    expect((await remainingIds([expired, lastDayKept, ended, running])).sort()).toEqual(
      [lastDayKept, ended, running].sort(),
    );
  });
});

describe('purge at start-up', () => {
  let app: INestApplication | undefined;

  afterAll(() => app?.close());

  it('deletes the expired groups as soon as the API starts, and only those', async () => {
    const expired = await createGroupEndingOn('2020-01-31');
    const today = new Date().toISOString().slice(0, 10);
    const running = await createGroupEndingOn(today);

    ({ app } = await startTestApp({ prisma }));

    expect(await remainingIds([expired, running])).toEqual([running]);
  });
});
