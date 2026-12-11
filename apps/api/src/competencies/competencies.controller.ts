import { Controller, ForbiddenException, Get, Inject, Query } from '@nestjs/common';
import {
  type Competency,
  type TrainerIdentity,
  type TrainingCode,
  TrainingCodeSchema,
} from '@tandem/schemas';
import { CurrentTrainer } from '../identity/decorators.js';
import { TrainersService } from '../trainers/trainers.service.js';
import { CompetenciesService } from './competencies.service.js';

/** The training is not one the current trainer teaches (A01). Same code as the group routes. */
const TRAINING_NOT_TAUGHT = 'TRAINING_NOT_TAUGHT';

/**
 * The competency framework, read only. Not personal data, so no `no-store`; a session is still
 * needed, like for every route but the trainer selection.
 */
@Controller('competencies')
export class CompetenciesController {
  constructor(
    @Inject(CompetenciesService) private readonly competencies: CompetenciesService,
    @Inject(TrainersService) private readonly trainers: TrainersService,
  ) {}

  /** `GET /competencies?trainingCode=DEV`: the competencies of a training the trainer teaches. */
  @Get()
  async list(
    @Query('trainingCode', { schema: TrainingCodeSchema }) trainingCode: TrainingCode,
    @CurrentTrainer() trainer: TrainerIdentity,
  ): Promise<Competency[]> {
    // Same rule as for groups: a trainer only works on the trainings they teach.
    if (!(await this.trainers.teaches(trainer.trainerId, trainingCode))) {
      throw new ForbiddenException(TRAINING_NOT_TAUGHT, { errorCode: TRAINING_NOT_TAUGHT });
    }
    return this.competencies.listForTraining(trainingCode);
  }
}
