import { Module } from '@nestjs/common';
import { CompetenciesService } from './competencies.service.js';

/** No route in V1: the competency framework is read by the other modules only. */
@Module({
  providers: [CompetenciesService],
  exports: [CompetenciesService],
})
export class CompetenciesModule {}
