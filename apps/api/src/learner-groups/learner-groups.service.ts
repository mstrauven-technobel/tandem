import { Inject, Injectable } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@tandem/db';
import { type LearnerGroup, LearnerGroupSchema, type NewLearnerGroup } from '@tandem/schemas';

/** The columns of a group, read in one query with its levels: an allow-list. */
const GROUP_COLUMNS = {
  id: true,
  trainingCode: true,
  size: true,
  participation: true,
  backgrounds: true,
  experience: true,
  softSkills: true,
  sources: true,
  presetId: true,
  version: true,
  endDate: true,
  updatedAt: true,
  levels: {
    select: {
      competencyCode: true,
      level0: true,
      level1: true,
      level2: true,
      level3: true,
      unknown: true,
    },
    orderBy: { competencyCode: 'asc' },
  },
} satisfies Prisma.LearnerGroupSelect;

type GroupRow = Prisma.LearnerGroupGetPayload<{ select: typeof GROUP_COLUMNS }>;

/** `2027-03-31` ↔ midnight UTC that day: the database stores a date and time, the API a day. */
const toDateTime = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
const toDay = (dateTime: Date): string => dateTime.toISOString().slice(0, 10);

/**
 * Back to the shape of the schemas, checked again: the JSON columns accept any JSON, and only Zod
 * holds the rules of an aggregated profile (totals, minorities).
 */
function toLearnerGroup(row: GroupRow): LearnerGroup {
  return LearnerGroupSchema.parse({
    profile: {
      groupId: row.id,
      trainingCode: row.trainingCode,
      size: row.size,
      backgrounds: row.backgrounds,
      experience: row.experience,
      competencies: row.levels.map((level) => ({
        code: level.competencyCode,
        levels: {
          '0': level.level0,
          '1': level.level1,
          '2': level.level2,
          '3': level.level3,
          unknown: level.unknown,
        },
      })),
      softSkills: row.softSkills,
      participation: row.participation,
      sources: row.sources,
      ...(row.presetId === null ? {} : { presetId: row.presetId }),
      version: row.version,
      updatedAt: row.updatedAt.toISOString(),
    },
    endDate: toDay(row.endDate),
  });
}

/**
 * The learner-groups module (simple form): the only one that reads the `learner_groups` and
 * `group_competency_levels` tables. Every read is filtered by the trainer of the group (A01).
 */
@Injectable()
export class LearnerGroupsService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  /**
   * Version 1 of the group, entered by its trainer. The levels are written by the same query as
   * the group: Prisma runs both in one transaction.
   */
  async create(trainerId: string, group: NewLearnerGroup): Promise<LearnerGroup> {
    const { description } = group;
    const row = await this.prisma.learnerGroup.create({
      data: {
        trainerId,
        trainingCode: description.trainingCode,
        size: description.size,
        participation: description.participation,
        backgrounds: description.backgrounds,
        experience: description.experience,
        softSkills: description.softSkills,
        // The persona prefills the form, the trainer saves it: the source is the trainer (ADR-0003).
        sources: ['TRAINER'],
        endDate: toDateTime(group.endDate),
        levels: {
          create: description.competencies.map(({ code, levels }) => ({
            competencyCode: code,
            level0: levels['0'],
            level1: levels['1'],
            level2: levels['2'],
            level3: levels['3'],
            unknown: levels.unknown,
          })),
        },
      },
      select: GROUP_COLUMNS,
    });
    return toLearnerGroup(row);
  }

  /** The groups of this trainer, the most recently changed first. */
  async listForTrainer(trainerId: string): Promise<LearnerGroup[]> {
    const rows = await this.prisma.learnerGroup.findMany({
      where: { trainerId },
      select: GROUP_COLUMNS,
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(toLearnerGroup);
  }

  /**
   * The group, only if it belongs to this trainer. The trainer filter is in the query itself, not
   * checked afterwards: another trainer's group is never read (A01).
   */
  async findForTrainer(trainerId: string, groupId: string): Promise<LearnerGroup | undefined> {
    const row = await this.prisma.learnerGroup.findFirst({
      where: { id: groupId, trainerId },
      select: GROUP_COLUMNS,
    });
    return row === null ? undefined : toLearnerGroup(row);
  }
}
