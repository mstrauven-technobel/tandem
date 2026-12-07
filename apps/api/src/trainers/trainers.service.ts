import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@tandem/db';
import type { TrainerIdentity } from '../identity/identity-provider.js';

/** The trainers module (simple form): the only one that reads the `trainers` table. */
@Injectable()
export class TrainersService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  /** The trainer as the session knows them, or `undefined` if the id is unknown. */
  async findIdentity(trainerId: string): Promise<TrainerIdentity | undefined> {
    const trainer = await this.prisma.trainer.findUnique({
      where: { id: trainerId },
      select: { id: true, displayName: true },
    });
    return trainer ? { trainerId: trainer.id, displayName: trainer.displayName } : undefined;
  }
}
