import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TrainersModule } from '../trainers/trainers.module.js';
import { TrainersService } from '../trainers/trainers.service.js';
import { HostGuard } from './host.guard.js';
import { IDENTITY_PROVIDER } from './identity-provider.js';
import { OriginGuard } from './origin.guard.js';
import { SessionController } from './session.controller.js';
import { SessionGuard } from './session.guard.js';
import { SimulatedIdentityProvider } from './simulated-identity-provider.js';

@Module({
  imports: [TrainersModule],
  controllers: [SessionController],
  providers: [
    {
      provide: IDENTITY_PROVIDER,
      useFactory: (trainers: TrainersService) => new SimulatedIdentityProvider(trainers, Date.now),
      inject: [TrainersService],
    },
    // In this order: who the request is for (Host), where it comes from (Origin), who sends it
    // (session). A rebound or forged request is refused (403) before anyone asks who sends it (401).
    { provide: APP_GUARD, useClass: HostGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class IdentityModule {}
