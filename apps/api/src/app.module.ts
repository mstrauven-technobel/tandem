import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { CompetenciesModule } from './competencies/competencies.module.js';
import { AppConfigSchema } from './config/app-config.js';
import { CourseMaterialsModule } from './course-materials/course-materials.module.js';
import { DatabaseModule } from './database/database.module.js';
import { AllExceptionsFilter } from './http/all-exceptions.filter.js';
import { IdentityModule } from './identity/identity.module.js';
import { LearnerGroupsModule } from './learner-groups/learner-groups.module.js';
import { TeachingAssistantModule } from './teaching-assistant/teaching-assistant.module.js';
import { TrainersModule } from './trainers/trainers.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: AppConfigSchema }),
    DatabaseModule,
    IdentityModule,
    TrainersModule,
    LearnerGroupsModule,
    CompetenciesModule,
    CourseMaterialsModule,
    TeachingAssistantModule,
  ],
  providers: [
    // Declared here rather than in main.ts, so that a test module built on AppModule has them too.
    // The pipe checks each parameter that carries a Zod schema (`@Body({ schema })`), and only those.
    { provide: APP_PIPE, useValue: new StandardSchemaValidationPipe() },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
