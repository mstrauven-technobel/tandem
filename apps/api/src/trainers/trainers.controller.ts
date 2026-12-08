import { Controller, Get, Header, Inject, UnauthorizedException } from '@nestjs/common';
import type { Trainer } from '@tandem/schemas';
import { CurrentTrainer } from '../identity/decorators.js';
import type { TrainerIdentity } from '../identity/identity-provider.js';
import { TrainersService } from './trainers.service.js';

@Controller('trainers')
export class TrainersController {
  constructor(@Inject(TrainersService) private readonly trainers: TrainersService) {}

  /** The current trainer's own profile. No `:trainerId` route: nobody reads another's profile (A01). */
  @Get('me')
  // Comfort levels and exclusions are for this trainer only: not kept on a shared classroom PC.
  @Header('Cache-Control', 'no-store')
  async me(@CurrentTrainer() trainer: TrainerIdentity): Promise<Trainer> {
    const profile = await this.trainers.findProfile(trainer.trainerId);
    // The session guard has just read this trainer: only a deletion in between gets here. A missing
    // trainer means "no session" (ADR-0009), as on every other route.
    if (!profile) throw new UnauthorizedException();
    return profile;
  }
}
