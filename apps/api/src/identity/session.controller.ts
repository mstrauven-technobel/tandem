// Routes of the simulated session (ADR-0009). They go away in V3: the OIDC provider opens the
// session instead of `POST /session`.
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { AppConfig } from '../config/app-config.js';
import { type SelectableTrainer, TrainersService } from '../trainers/trainers.service.js';
import { CurrentTrainer, Public } from './decorators.js';
import type { TrainerIdentity } from './identity-provider.js';
import {
  newSessionCookie,
  SESSION_COOKIE,
  SESSION_DURATION_MS,
  sessionCookieOptions,
} from './session-cookie.js';

const OpenSessionBody = z.object({ trainerId: z.uuid() });

/** The part of the Express response used here, without depending on Express types. */
interface CookieResponse {
  cookie(name: string, value: unknown, options: object): unknown;
  clearCookie(name: string, options: object): unknown;
}

@Controller('session')
export class SessionController {
  private readonly logger = new Logger(SessionController.name);
  private readonly cookieOptions: ReturnType<typeof sessionCookieOptions>;

  constructor(
    @Inject(TrainersService) private readonly trainers: TrainersService,
    @Inject(ConfigService) config: ConfigService<AppConfig, true>,
  ) {
    this.cookieOptions = sessionCookieOptions(config.get('WEB_ORIGIN', { infer: true }));
  }

  /**
   * The fictitious trainers to choose from, before a session exists: id and name only. Here rather
   * than in the trainers module, so that it goes away in V3 with the rest of the simulation, and a
   * public list of real names never survives the move to OIDC (ADR-0009).
   */
  @Public()
  @Get('trainers')
  listTrainers(): Promise<SelectableTrainer[]> {
    return this.trainers.listSelectable();
  }

  /** Chooses a fictitious trainer. An unknown id gets the same bare 401 as a bad session. */
  @Public()
  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async open(
    @Body({ schema: OpenSessionBody }) body: z.infer<typeof OpenSessionBody>,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<void> {
    const trainer = await this.trainers.findById(body.trainerId);
    if (!trainer) throw new UnauthorizedException();
    response.cookie(SESSION_COOKIE, newSessionCookie(trainer.id, Date.now()), {
      ...this.cookieOptions,
      signed: true,
      maxAge: SESSION_DURATION_MS,
    });
    // A09: the id only, never the name nor the cookie.
    this.logger.log(`Session opened for trainer ${trainer.id}`);
  }

  @Get()
  current(@CurrentTrainer() trainer: TrainerIdentity): TrainerIdentity {
    return trainer;
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  close(
    @CurrentTrainer() trainer: TrainerIdentity,
    @Res({ passthrough: true }) response: CookieResponse,
  ): void {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions);
    this.logger.log(`Session closed for trainer ${trainer.trainerId}`);
  }
}
