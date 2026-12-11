import { Module } from '@nestjs/common';
import { TrainersModule } from '../trainers/trainers.module.js';
import { CompetenciesController } from './competencies.controller.js';
import { CompetenciesService } from './competencies.service.js';

/** One route, read only: the framework of a training, for the group profile form (n° 16). */
@Module({
  imports: [TrainersModule],
  controllers: [CompetenciesController],
  providers: [CompetenciesService],
  exports: [CompetenciesService],
})
export class CompetenciesModule {}
