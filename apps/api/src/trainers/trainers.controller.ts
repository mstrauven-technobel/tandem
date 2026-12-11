import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Put,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type Trainer,
  type TrainerIdentity,
  type TrainerPreferencesUpdate,
  TrainerPreferencesUpdateSchema,
} from '@tandem/schemas';
import { CurrentTrainer } from '../identity/decorators.js';
import { TrainersService } from './trainers.service.js';

const UNKNOWN_METHOD = 'UNKNOWN_METHOD';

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

  /**
   * Replaces the current trainer's preferences (CA13) and gives back the profile. Only `me`: the
   * trainer comes from the session, never from the request (A01). The session guard, the origin
   * guard and the Zod pipe have run before.
   */
  @Put('me/preferences')
  @Header('Cache-Control', 'no-store')
  async updatePreferences(
    @Body({ schema: TrainerPreferencesUpdateSchema }) body: TrainerPreferencesUpdate,
    @CurrentTrainer() trainer: TrainerIdentity,
  ): Promise<Trainer> {
    const result = await this.trainers.updatePreferences(trainer.trainerId, body);
    switch (result.status) {
      case 'UNKNOWN_METHOD':
        throw new UnprocessableEntityException(UNKNOWN_METHOD, { errorCode: UNKNOWN_METHOD });
      case 'NOT_FOUND':
        throw new UnauthorizedException();
      case 'UPDATED':
        return result.trainer;
    }
  }
}
