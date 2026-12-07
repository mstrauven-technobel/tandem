// The real AppModule on a free port of 127.0.0.1, with what must stay out of the tests replaced:
// the database by a temporary one, ChromaDB by the fake VectorStore, the model by a word counter
// (no network, no model to load, testing.md). The rest (guards, pipes, filter) is the real one.
import 'reflect-metadata';
import type { INestApplication, Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@tandem/db';
import type { LocalEmbedder } from '@tandem/embeddings';
import { FakeVectorStore, type VectorStore } from '@tandem/vector-store';
import { AppModule } from '../app.module.js';
import type { AppConfig } from '../config/app-config.js';
import { configureApp } from '../configure-app.js';
import {
  DOCUMENT_EXTRACTOR,
  type DocumentExtractor,
} from '../course-materials/application/document-extractor.js';
import { LOCAL_EMBEDDER, VECTOR_STORE } from '../course-materials/course-materials.tokens.js';
import { FakeDocumentExtractor } from '../course-materials/testing/fake-document-extractor.js';
import { IDENTITY_PROVIDER, type IdentityProvider } from '../identity/identity-provider.js';

/** One word, one token: enough for the chunk budget without the model. */
export const countWords = (text: string): number =>
  text.split(/\s+/).filter((word) => word !== '').length;

const wordCountingEmbedder: LocalEmbedder = {
  countPassageTokens: countWords,
  embedPassages: () => Promise.reject(new Error('No model in the tests')),
  embedQuery: () => Promise.reject(new Error('No model in the tests')),
};

export interface TestAppOptions {
  prisma: PrismaClient;
  /** Controllers written for the test, next to those of the API. */
  controllers?: Type[];
  /** The real simulated identity when absent. */
  identityProvider?: IdentityProvider;
  documentExtractor?: DocumentExtractor;
  vectorStore?: VectorStore;
}

export interface TestApp {
  app: INestApplication;
  url: string;
  /** The origin the origin guard expects (WEB_ORIGIN). */
  webOrigin: string;
}

export async function startTestApp(options: TestAppOptions): Promise<TestApp> {
  let builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  })
    .overrideProvider(PrismaClient)
    .useValue(options.prisma)
    .overrideProvider(LOCAL_EMBEDDER)
    .useValue(wordCountingEmbedder)
    .overrideProvider(VECTOR_STORE)
    .useValue(options.vectorStore ?? new FakeVectorStore())
    .overrideProvider(DOCUMENT_EXTRACTOR)
    .useValue(options.documentExtractor ?? FakeDocumentExtractor.withPages('Les boucles'));
  if (options.identityProvider) {
    builder = builder.overrideProvider(IDENTITY_PROVIDER).useValue(options.identityProvider);
  }

  const app = (await builder.compile()).createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return {
    app,
    url: await app.getUrl(),
    webOrigin: app.get<ConfigService<AppConfig, true>>(ConfigService).get('WEB_ORIGIN', {
      infer: true,
    }),
  };
}
