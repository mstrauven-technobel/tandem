import { Module } from '@nestjs/common';
import { TrainersModule } from '../trainers/trainers.module.js';
import { GroupPersonasController } from './group-personas.controller.js';
import { GroupPersonasService } from './group-personas.service.js';
import { LearnerGroupsController } from './learner-groups.controller.js';
import { LearnerGroupsService } from './learner-groups.service.js';

@Module({
  imports: [TrainersModule],
  controllers: [LearnerGroupsController, GroupPersonasController],
  providers: [LearnerGroupsService, GroupPersonasService],
  exports: [LearnerGroupsService],
})
export class LearnerGroupsModule {}
