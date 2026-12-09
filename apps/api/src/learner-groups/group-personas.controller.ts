import { Controller, Get, Inject } from '@nestjs/common';
import type { GroupPersona } from '@tandem/schemas';
import { GroupPersonasService } from './group-personas.service.js';

/**
 * Fictitious typical groups, the same for every trainer: no personal data, so no `no-store`. A
 * session is still needed, like for every route but the trainer selection.
 */
@Controller('group-personas')
export class GroupPersonasController {
  constructor(@Inject(GroupPersonasService) private readonly personas: GroupPersonasService) {}

  @Get()
  list(): readonly GroupPersona[] {
    return this.personas.list();
  }
}
