import { Module } from '@nestjs/common';
import { TrainersService } from './trainers.service.js';

@Module({
  providers: [TrainersService],
  exports: [TrainersService],
})
export class TrainersModule {}
