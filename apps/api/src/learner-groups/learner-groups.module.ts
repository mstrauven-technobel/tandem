import { Module } from '@nestjs/common';
import { TrainersModule } from '../trainers/trainers.module.js';
import { LearnerGroupsController } from './learner-groups.controller.js';
import { LearnerGroupsService } from './learner-groups.service.js';

@Module({
  imports: [TrainersModule],
  controllers: [LearnerGroupsController],
  providers: [LearnerGroupsService],
  exports: [LearnerGroupsService],
})
export class LearnerGroupsModule {}
