import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@tandem/db';

/** A trainer as the other modules may see them: no preference, no method comfort. */
export interface TrainerSummary {
  id: string;
  /** Fictitious in V1. Never sent to the LLM. */
  displayName: string;
}

/**
 * The trainers module (simple form): the only one that reads the `trainers` and
 * `trainer_trainings` tables (architecture.md).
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
}
