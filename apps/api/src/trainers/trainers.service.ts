import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@tandem/db';
import {
  type TeachingMethodSummary,
  TeachingMethodSummarySchema,
  type Trainer,
  type TrainerIdentity,
  type TrainerPreferencesUpdate,
  TrainerSchema,
} from '@tandem/schemas';

/** Why a change of preferences was refused, or the profile once changed. */
export type PreferencesUpdateResult =
  { status: 'UPDATED'; trainer: Trainer } | { status: 'UNKNOWN_METHOD' } | { status: 'NOT_FOUND' };

const hasPrismaCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code;

/**
 * The trainers module (simple form): the only one that reads the `trainers`, `trainer_trainings`,
 * `trainer_methods` and `teaching_methods` tables (architecture.md). `teaching_methods` holds only
 * the codes and names of the catalogue, which the trainer rates; the cards are in ChromaDB.
 */
@Injectable()
export class TrainersService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  /** The trainer as the other modules may see them (no preference), or `undefined` if unknown. */
  async findById(trainerId: string): Promise<TrainerIdentity | undefined> {
    const trainer = await this.prisma.trainer.findUnique({
      where: { id: trainerId },
      select: { id: true, displayName: true },
    });
    return trainer ? { trainerId: trainer.id, displayName: trainer.displayName } : undefined;
  }

  /** Whether the trainer teaches this training: they only work on the trainings they teach. */
  async teaches(trainerId: string, trainingCode: string): Promise<boolean> {
    const link = await this.prisma.trainerTraining.findUnique({
      where: { trainerId_trainingCode: { trainerId, trainingCode } },
      select: { trainerId: true },
    });
    return link !== null;
  }

  /** The codes of the trainings the trainer teaches, sorted; empty for an unknown trainer. */
  async trainingCodes(trainerId: string): Promise<string[]> {
    const links = await this.prisma.trainerTraining.findMany({
      where: { trainerId },
      select: { trainingCode: true },
      orderBy: { trainingCode: 'asc' },
    });
    return links.map(({ trainingCode }) => trainingCode);
  }

  /** Every trainer, id and name only: the list shown before a session is open. */
  async listSelectable(): Promise<TrainerIdentity[]> {
    const trainers = await this.prisma.trainer.findMany({
      select: { id: true, displayName: true },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
    });
    return trainers.map(({ id, displayName }) => ({ trainerId: id, displayName }));
  }

  /**
   * The full profile of a trainer, for that trainer only: comfort levels and exclusions are never
   * shown to anyone else. Checked by `TrainerSchema` after the read, as the database does not hold
   * every rule (a theory block longer than the day, for instance).
   */
  async findProfile(trainerId: string): Promise<Trainer | undefined> {
    const trainer = await this.prisma.trainer.findUnique({
      where: { id: trainerId },
      select: {
        id: true,
        displayName: true,
        dayLengthMin: true,
        maxTheoryBlockMin: true,
        breakEveryMin: true,
        trainings: { select: { trainingCode: true }, orderBy: { trainingCode: 'asc' } },
        methods: {
          select: { methodCode: true, comfort: true, excluded: true, exclusionReason: true },
          orderBy: { methodCode: 'asc' },
        },
      },
    });
    if (!trainer) return undefined;

    // One row per method in the database, two lists in the profile: the CHECK constraint
    // guarantees a row is either excluded or has a comfort level, never both.
    const methodComfort = trainer.methods.flatMap(({ methodCode, comfort }) =>
      comfort === null ? [] : [{ methodCode, level: comfort }],
    );
    const excludedMethods = trainer.methods
      .filter(({ excluded }) => excluded)
      .map(({ methodCode, exclusionReason }) =>
        exclusionReason === null ? { methodCode } : { methodCode, reason: exclusionReason },
      );

    return TrainerSchema.parse({
      trainerId: trainer.id,
      displayName: trainer.displayName,
      trainings: trainer.trainings.map(({ trainingCode }) => trainingCode),
      planPreferences: {
        dayLengthMin: trainer.dayLengthMin,
        maxTheoryBlockMin: trainer.maxTheoryBlockMin,
        breakEveryMin: trainer.breakEveryMin,
      },
      methodComfort,
      excludedMethods,
    });
  }

  /** The catalogue of methods, by name: the rows of the preferences screen. */
  async listMethods(): Promise<TeachingMethodSummary[]> {
    const methods = await this.prisma.teachingMethod.findMany({
      select: { code: true, name: true },
      orderBy: [{ name: 'asc' }, { code: 'asc' }],
    });
    return methods.map((method) => TeachingMethodSummarySchema.parse(method));
  }

  /**
   * Replaces the trainer's preferences with the ones sent (CA13), in one transaction: the old
   * method rows are never deleted without the new ones written. A method in neither list goes back
   * to "not set". The last save wins: only the trainer changes their own preferences.
   */
  async updatePreferences(
    trainerId: string,
    { planPreferences, methodComfort, excludedMethods }: TrainerPreferencesUpdate,
  ): Promise<PreferencesUpdateResult> {
    try {
      await this.prisma.$transaction([
        this.prisma.trainer.update({ where: { id: trainerId }, data: planPreferences }),
        this.prisma.trainerMethod.deleteMany({ where: { trainerId } }),
        this.prisma.trainerMethod.createMany({
          data: [
            ...methodComfort.map(({ methodCode, level }) => ({
              trainerId,
              methodCode,
              comfort: level,
            })),
            ...excludedMethods.map(({ methodCode, reason }) => ({
              trainerId,
              methodCode,
              excluded: true,
              exclusionReason: reason ?? null,
            })),
          ],
        }),
      ]);
    } catch (error) {
      // The transaction is rolled back: the previous preferences are still there.
      // P2003: a method code missing from the catalogue (foreign key).
      if (hasPrismaCode(error, 'P2003')) return { status: 'UNKNOWN_METHOD' };
      // P2025: the trainer was deleted since the session guard read them.
      if (hasPrismaCode(error, 'P2025')) return { status: 'NOT_FOUND' };
      throw error;
    }
    const trainer = await this.findProfile(trainerId);
    return trainer ? { status: 'UPDATED', trainer } : { status: 'NOT_FOUND' };
  }
}
