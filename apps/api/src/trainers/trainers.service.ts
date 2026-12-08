import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@tandem/db';
import { type Trainer, TrainerSchema } from '@tandem/schemas';

/** A trainer as the other modules may see them: no preference, no method comfort. */
export interface TrainerSummary {
  id: string;
  /** Fictitious in V1. Never sent to the LLM. */
  displayName: string;
}

/** A trainer to pick when opening the simulated session (ADR-0009). */
export interface SelectableTrainer {
  trainerId: string;
  displayName: string;
}

/**
 * The trainers module (simple form): the only one that reads the `trainers`, `trainer_trainings`
 * and `trainer_methods` tables (architecture.md).
 */
@Injectable()
export class TrainersService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  /** The trainer, or `undefined` if the id is unknown. */
  async findById(trainerId: string): Promise<TrainerSummary | undefined> {
    const trainer = await this.prisma.trainer.findUnique({
      where: { id: trainerId },
      select: { id: true, displayName: true },
    });
    return trainer ?? undefined;
  }

  /** Whether the trainer teaches this training: they only work on the trainings they teach. */
  async teaches(trainerId: string, trainingCode: string): Promise<boolean> {
    const link = await this.prisma.trainerTraining.findUnique({
      where: { trainerId_trainingCode: { trainerId, trainingCode } },
      select: { trainerId: true },
    });
    return link !== null;
  }

  /** Every trainer, id and name only: the list shown before a session is open. */
  async listSelectable(): Promise<SelectableTrainer[]> {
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
}
