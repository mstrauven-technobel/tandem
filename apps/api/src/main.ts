// Started by tsx (ADR-0008): `npm run start -w @tandem/api`.
// First import: the NestJS decorators record their metadata through it.
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { AppConfig } from './config/app-config.js';
import { configureApp } from './configure-app.js';

const app = await NestFactory.create(AppModule);
configureApp(app);
const config = app.get<ConfigService<AppConfig, true>>(ConfigService);
// Local only in V1, like ChromaDB: the API is not reachable from another machine.
await app.listen(config.get('PORT', { infer: true }), '127.0.0.1');
