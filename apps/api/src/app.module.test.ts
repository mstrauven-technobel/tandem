// The real AppModule and configureApp, with a controller written for the test: the socket is real
// (a free port on 127.0.0.1), no route of Tandem is needed. The session is the fake one: the
// identity has its own tests (identity/session.test.ts).
import 'reflect-metadata';
import {
  Body,
  Controller,
  Get,
  type INestApplication,
  Logger,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@tandem/db';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppModule } from './app.module.js';
import type { AppConfig } from './config/app-config.js';
import { configureApp } from './configure-app.js';
import { IDENTITY_PROVIDER } from './identity/identity-provider.js';
import { FakeIdentityProvider } from './identity/testing/fake-identity-provider.js';
import { createTemporaryDatabase, type TemporaryDatabase } from './testing/temporary-database.js';

const ProbeBody = z.object({ trainingCode: z.enum(['DEV', 'NET']) });

@Controller('probe')
class ProbeController {
  @Post()
  echo(@Body({ schema: ProbeBody }) body: z.infer<typeof ProbeBody>) {
    return body;
  }

  @Get('closed-code')
  closedCode(): never {
    throw new NotFoundException('Document 42 of trainer Alice', { errorCode: 'NOT_FOUND' });
  }

  @Get('crash')
  crash(): never {
    throw new Error('SELECT * FROM trainers WHERE name = "Alice"');
  }
}

let database: TemporaryDatabase;
let app: INestApplication;
let url: string;
let webOrigin: string;

beforeAll(async () => {
  database = createTemporaryDatabase();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProbeController],
  })
    .overrideProvider(PrismaClient)
    .useValue(database.prisma)
    .overrideProvider(IDENTITY_PROVIDER)
    .useValue(
      new FakeIdentityProvider({
        trainerId: '0b6c3c1e-8f2a-4d7e-9a51-2f4d6b8c1a3e',
        displayName: 'Alice Martin',
      }),
    )
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
  webOrigin = app.get<ConfigService<AppConfig, true>>(ConfigService).get('WEB_ORIGIN', {
    infer: true,
  });
});

afterAll(async () => {
  await app.close();
  await database.remove();
});

const postJson = (body: unknown) =>
  fetch(`${url}/probe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: webOrigin },
    body: JSON.stringify(body),
  });

describe('AppModule', () => {
  it('validates a body with its Zod schema', async () => {
    const response = await postJson({ trainingCode: 'DEV' });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ trainingCode: 'DEV' });
  });

  it('refuses an invalid body with a bare 400, without the validation detail', async () => {
    const response = await postJson({ trainingCode: 'XXX' });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ statusCode: 400 });
  });

  it('keeps the closed error code, never the message', async () => {
    const response = await fetch(`${url}/probe/closed-code`);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ statusCode: 404, errorCode: 'NOT_FOUND' });
  });

  it('answers an unexpected error with a bare 500', async () => {
    const response = await fetch(`${url}/probe/crash`);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ statusCode: 500 });
  });

  it('logs the type of an unexpected error and where it happened, not its message', async () => {
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    try {
      await fetch(`${url}/probe/crash`);
      const output = logged.mock.calls.map((call) => String(call[0])).join('\n');
      expect(output).toContain('Error');
      expect(output).toContain('app.module.test.ts');
      expect(output).not.toContain('Alice');
    } finally {
      logged.mockRestore();
    }
  });

  it('answers an unknown route without saying which', async () => {
    const response = await fetch(`${url}/nowhere`);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ statusCode: 404 });
  });

  it('sends the security headers of Helmet', async () => {
    const response = await fetch(`${url}/nowhere`);

    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(response.headers.get('x-powered-by')).toBeNull();
  });

  it('allows the front, and only the front, as CORS origin', async () => {
    const response = await fetch(`${url}/nowhere`, { headers: { origin: 'https://evil.example' } });

    expect(response.headers.get('access-control-allow-origin')).toBe(webOrigin);
  });
});
