import { Module } from '@nestjs/common';
import { TeachingMethodCatalogController } from './teaching-method-catalog.controller.js';
import { TrainersController } from './trainers.controller.js';
import { TrainersService } from './trainers.service.js';

@Module({
  controllers: [TrainersController, TeachingMethodCatalogController],
  providers: [TrainersService],
  exports: [TrainersService],
})
export class TrainersModule {}
