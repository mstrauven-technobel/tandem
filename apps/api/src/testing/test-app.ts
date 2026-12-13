// The real AppModule on a free port of 127.0.0.1, with what must stay out of the tests replaced
// (no network, no model to load, no cost, testing.md):
// - the database by a temporary one;
// - ChromaDB by the fake VectorStore, and the MCP server by the fake CourseMaterialSearch;
// - the model by a word counter;
// - the indexing worker by the same indexing run in the thread, on that fake;
// - the LLM by the fake LlmProvider.
// The rest (guards, pipes, filter) is the real one.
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
  COURSE_MATERIAL_SEARCH,
  type CourseMaterialSearch,
} from '../course-materials/application/course-material-search.js';
import {
  DOCUMENT_EXTRACTOR,
  type DocumentExtractor,
} from '../course-materials/application/document-extractor.js';
import {
  INDEX_REFERENCE_PAGES,
  indexReferencePages,
  type IndexReferencePages,
} from '../course-materials/application/index-reference-pages.js';
import { LOCAL_EMBEDDER, VECTOR_STORE } from '../course-materials/course-materials.tokens.js';
import { DOCUMENT_LIMITS } from '../course-materials/domain/document-extraction.js';
import { FakeCourseMaterialSearch } from '../course-materials/testing/fake-course-material-search.js';
import { FakeDocumentExtractor } from '../course-materials/testing/fake-document-extractor.js';
import { IDENTITY_PROVIDER, type IdentityProvider } from '../identity/identity-provider.js';
import { LLM_PROVIDER, type LlmProvider } from '../teaching-assistant/application/llm-provider.js';
import { VECTOR_STORE as TEACHING_ASSISTANT_VECTOR_STORE } from '../teaching-assistant/teaching-assistant.tokens.js';
import { FakeLlmProvider } from '../teaching-assistant/testing/fake-llm-provider.js';
import { countWords } from './count-words.js';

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
  /** No section when absent. */
  materialSearch?: CourseMaterialSearch;
  /** A fake with no answer when absent: a test that reaches the LLM must give its answers. */
  llmProvider?: LlmProvider;
}

export interface TestApp {
  app: INestApplication;
  url: string;
  /** The origin the origin guard expects (WEB_ORIGIN). */
  webOrigin: string;
}

export async function startTestApp(options: TestAppOptions): Promise<TestApp> {
  const vectorStore = options.vectorStore ?? new FakeVectorStore();
  // Never the worker: it would open the real ChromaDB (it is tested in test:integration).
  const indexInThread: IndexReferencePages = (indexing) =>
    indexReferencePages(indexing, {
      vectorStore,
      countPassageTokens: countWords,
      limits: DOCUMENT_LIMITS,
    });
  let builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  })
    .overrideProvider(PrismaClient)
    .useValue(options.prisma)
    .overrideProvider(LOCAL_EMBEDDER)
    .useValue(wordCountingEmbedder)
    .overrideProvider(VECTOR_STORE)
    .useValue(vectorStore)
    .overrideProvider(TEACHING_ASSISTANT_VECTOR_STORE)
    .useValue(vectorStore)
    .overrideProvider(COURSE_MATERIAL_SEARCH)
    .useValue(options.materialSearch ?? new FakeCourseMaterialSearch([]))
    .overrideProvider(LLM_PROVIDER)
    .useValue(options.llmProvider ?? new FakeLlmProvider())
    .overrideProvider(INDEX_REFERENCE_PAGES)
    .useValue(indexInThread)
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
