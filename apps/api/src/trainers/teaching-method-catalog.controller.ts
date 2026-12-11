import { Controller, Get, Inject } from '@nestjs/common';
import type { TeachingMethodSummary } from '@tandem/schemas';
import { TrainersService } from './trainers.service.js';

/**
 * The catalogue of teaching methods, code and name: what a trainer rates or excludes. The same for
 * every trainer, and nothing personal: no `no-store`. The session guard still applies, as everywhere.
 */
@Controller('teaching-methods')
export class TeachingMethodCatalogController {
  constructor(@Inject(TrainersService) private readonly trainers: TrainersService) {}

  @Get()
  list(): Promise<TeachingMethodSummary[]> {
    return this.trainers.listMethods();
  }
}
