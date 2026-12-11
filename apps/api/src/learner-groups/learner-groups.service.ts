import { Inject, Injectable } from '@nestjs/common';
import { type Prisma, PrismaClient } from '@tandem/db';
import {
  type GroupDescription,
  type GroupProfileUpdate,
  type LearnerGroup,
  LearnerGroupSchema,
  type NewLearnerGroup,
} from '@tandem/schemas';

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
      version: row.version,
      updatedAt: row.updatedAt.toISOString(),
    },
    endDate: toDay(row.endDate),
  });
}

/** One row of `group_competency_levels` per competency of the description. */
const toLevelRows = (competencies: GroupDescription['competencies']) =>
  competencies.map(({ code, levels }) => ({
    competencyCode: code,
    level0: levels['0'],
    level1: levels['1'],
    level2: levels['2'],
    level3: levels['3'],
    unknown: levels.unknown,
  }));

/** The columns a description fills, the same on creation and on update. */
const toDescriptionColumns = (description: GroupDescription) => ({
  size: description.size,
  participation: description.participation,
  backgrounds: description.backgrounds,
  experience: description.experience,
  softSkills: description.softSkills,
});

/**
 * A competency code with the right prefix (checked by the schema), but missing from the framework
 * (checked by the database).
 */
type UnknownCompetency = { status: 'UNKNOWN_COMPETENCY' };

/** Why a creation was refused, or the group once created. */
export type GroupCreationResult = { status: 'CREATED'; group: LearnerGroup } | UnknownCompetency;

/** Why an update was refused, or the group once updated. */
export type ProfileUpdateResult =
  | { status: 'UPDATED'; group: LearnerGroup }
  | { status: 'NOT_FOUND' }
  | { status: 'TRAINING_CHANGED' }
  | { status: 'VERSION_CONFLICT' }
  | UnknownCompetency;

const hasPrismaCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code;

/** Prisma's code for an update whose `where` matched no row. */
const isRecordNotFound = (error: unknown): boolean => hasPrismaCode(error, 'P2025');

/**
 * Prisma's code for a foreign key that points to nothing. On these writes, only the competency can
 * be missing: the training is checked by `teaches()`, the trainer by the session guard on each
 * request (only a deletion in between would get here), and no trigger runs on these tables. To be
 * replaced by a read through the competencies module when it exists.
 */
const isForeignKeyViolation = (error: unknown): boolean => hasPrismaCode(error, 'P2003');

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
  async create(trainerId: string, group: NewLearnerGroup): Promise<GroupCreationResult> {
    const { description } = group;
    try {
      const row = await this.prisma.learnerGroup.create({
        data: {
          trainerId,
          trainingCode: description.trainingCode,
          ...toDescriptionColumns(description),
          // The persona prefills the form, the trainer saves it: the source is the trainer (ADR-0003).
          sources: ['TRAINER'],
          endDate: toDateTime(group.endDate),
          levels: { create: toLevelRows(description.competencies) },
        },
        select: GROUP_COLUMNS,
      });
      return { status: 'CREATED', group: toLearnerGroup(row) };
    } catch (error) {
      if (isForeignKeyViolation(error)) return { status: 'UNKNOWN_COMPETENCY' };
      throw error;
    }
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

  /**
   * The next version of the profile: the description is replaced, the version goes up by one, so
   * that a generation keeps citing the version it was made from (ADR-0003). One transaction: the
   * old levels are never deleted without the new ones written.
   */
  async updateProfile(
    trainerId: string,
    groupId: string,
    update: GroupProfileUpdate,
  ): Promise<ProfileUpdateResult> {
    const { description, expectedVersion } = update;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.learnerGroup.findFirst({
          where: { id: groupId, trainerId },
          select: { trainingCode: true, version: true },
        });
        if (!current) return { status: 'NOT_FOUND' };
        // Its generations and competencies belong to its training: another training, another group.
        if (current.trainingCode !== description.trainingCode)
          return { status: 'TRAINING_CHANGED' };
        if (current.version !== expectedVersion) return { status: 'VERSION_CONFLICT' };

        await tx.groupCompetencyLevel.deleteMany({ where: { groupId } });
        const row = await tx.learnerGroup.update({
          // The version again: a write that slipped in since the read above matches no row (P2025).
          where: { id: groupId, version: expectedVersion },
          data: {
            ...toDescriptionColumns(description),
            version: { increment: 1 },
            levels: { create: toLevelRows(description.competencies) },
          },
          select: GROUP_COLUMNS,
        });
        return { status: 'UPDATED', group: toLearnerGroup(row) };
      });
    } catch (error) {
      // The transaction is rolled back before we get here: the old levels are still there.
      if (isRecordNotFound(error)) return { status: 'VERSION_CONFLICT' };
      if (isForeignKeyViolation(error)) return { status: 'UNKNOWN_COMPETENCY' };
      throw error;
    }
  }

  /**
   * Deletes the group, only if it belongs to this trainer (the filter is in the query, A01): the
   * same deletion as the purge at the end of the session. Its levels go with it (cascade); its
   * generations stay, without their group link, and lose their cache key (trigger), so that no
   * generation is served again for a group that no longer exists.
   * @returns whether a group was deleted.
   */
  async deleteForTrainer(trainerId: string, groupId: string): Promise<boolean> {
    const { count } = await this.prisma.learnerGroup.deleteMany({
      where: { id: groupId, trainerId },
    });
    return count === 1;
  }
}
