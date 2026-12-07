import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppConfigSchema } from './config/app-config.js';
import { AllExceptionsFilter } from './http/all-exceptions.filter.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validationSchema: AppConfigSchema })],
  providers: [
    // Declared here rather than in main.ts, so that a test module built on AppModule has them too.
    // The pipe checks each parameter that carries a Zod schema (`@Body({ schema })`), and only those.
    { provide: APP_PIPE, useValue: new StandardSchemaValidationPipe() },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
