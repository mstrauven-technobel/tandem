import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { isForeignKeyViolation, isRecordNotFound, type Prisma, PrismaClient } from '@tandem/db';
import {
  type GroupDescription,
  type GroupProfileUpdate,
  type LearnerGroup,
  LearnerGroupSchema,
  type NewLearnerGroup,
  PROFILE_RETENTION_MONTHS,
} from '@tandem/schemas';
import { addMonths } from '@tandem/schemas/days';

/**
 * The purge runs at start-up, then every hour: the API may run for days without a restart. Every
 * hour rather than every day: a group is deleted at most an hour after its last day kept, and a
 * failed run (database locked by Prisma Studio) is retried an hour later, not a day. The query is
 * cheap: the groups whose session is over, in a small table.
 */
const PURGE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * What a failed purge logs: the type of the error and its code (`P2034`, `SQLITE_BUSY`…), a closed
 * value that tells a lock from a corrupted row. Never the message: a Prisma message copies its
 * arguments (A09).
 */
const describePurgeError = (error: unknown): string => {
  if (!(error instanceof Error)) return typeof error;
  const code = 'code' in error && typeof error.code === 'string' ? ` (${error.code})` : '';
  return `${error.name}${code}`;
};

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

/**
 * The learner-groups module (simple form): the only one that reads the `learner_groups` and
 * `group_competency_levels` tables. Every read is filtered by the trainer of the group (A01).
 */
@Injectable()
export class LearnerGroupsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(LearnerGroupsService.name);
  private purgeTimer: NodeJS.Timeout | undefined;

  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  /**
   * Purges at once, then every hour, without waiting for anyone (recap, data preservation rules):
   * the profile of a group is kept until the end of its session plus PROFILE_RETENTION_MONTHS.
   */
  async onApplicationBootstrap(): Promise<void> {
    await this.purge();
    this.purgeTimer = setInterval(() => void this.purge(), PURGE_INTERVAL_MS);
    // The timer alone never keeps the process alive.
    this.purgeTimer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.purgeTimer);
  }

  private async purge(): Promise<void> {
    try {
      // Today in UTC, like the end date checked at creation.
      const count = await this.deleteExpired(new Date().toISOString().slice(0, 10));
      // A09: a count, never a value of a profile.
      if (count > 0) this.logger.log(`Purged ${count} learner group(s) past their retention`);
    } catch (error) {
      // The next run tries again, and a failed purge never stops the API.
      this.logger.error(`Purge of learner groups failed: ${describePurgeError(error)}`);
    }
  }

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
      // On these writes, only the competency can be missing: the training is checked by
      // `teaches()`, the trainer by the session guard on each request (only a deletion in between
      // would get here), and no trigger runs on these tables. To be replaced by a read through the
      // competencies module when it exists.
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
  async getForTrainer(trainerId: string, groupId: string): Promise<LearnerGroup | null> {
    const row = await this.prisma.learnerGroup.findFirst({
      where: { id: groupId, trainerId },
      select: GROUP_COLUMNS,
    });
    return row === null ? null : toLearnerGroup(row);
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
   * Deletes every group kept past its retention: the day after the end of its session plus
   * PROFILE_RETENTION_MONTHS (the day the front shows, `purgeDay`, is the last one kept). The same
   * deletion as `deleteForTrainer`, for every trainer: levels by cascade, generations kept without
   * their group link nor cache key (trigger).
   * @param today the current day, `YYYY-MM-DD`.
   * @returns how many groups were deleted.
   */
  async deleteExpired(today: string): Promise<number> {
    // The sessions already over, then the exact day in code: `addMonths` is the front's count.
    const ended = await this.prisma.learnerGroup.findMany({
      where: { endDate: { lt: toDateTime(today) } },
      select: { id: true, endDate: true },
    });
    const expiredIds = ended
      .filter(({ endDate }) => addMonths(toDay(endDate), PROFILE_RETENTION_MONTHS) < today)
      .map(({ id }) => id);
    if (expiredIds.length === 0) return 0;
    const { count } = await this.prisma.learnerGroup.deleteMany({
      where: { id: { in: expiredIds } },
    });
    return count;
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
