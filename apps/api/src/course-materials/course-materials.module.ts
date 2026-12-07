// Wiring of course-materials: port → adapter, by token (architecture.md). The use case has no
// decorator: it is built here, with Prisma (ADR-0007) and the limits of the configuration.
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@tandem/db';
import { createLocalEmbedder, type LocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore, type VectorStore } from '@tandem/vector-store';
import type { AppConfig } from '../config/app-config.js';
import { DOCUMENT_EXTRACTOR, type DocumentExtractor } from './application/document-extractor.js';
import { ImportReferenceDocument } from './application/import-reference-document.js';
import {
  INDEX_REFERENCE_PAGES,
  indexReferencePages,
  type IndexReferencePages,
} from './application/index-reference-pages.js';
import { LOCAL_EMBEDDER, VECTOR_STORE } from './course-materials.tokens.js';
import { DOCUMENT_LIMITS, type DocumentLimits } from './domain/document-extraction.js';
import { UnpdfDocumentExtractor } from './infrastructure/unpdf-document-extractor.js';
import { TrainersModule } from '../trainers/trainers.module.js';
import { ImportLock, ImportLockInterceptor } from './presentation/import-lock.interceptor.js';
import { ReferenceDocumentsController } from './presentation/reference-documents.controller.js';

/** The limits of ADR-0005, with the heap of the PDF reader taken from the configuration. */
const limitsFrom = (config: ConfigService<AppConfig, true>): DocumentLimits => ({
  ...DOCUMENT_LIMITS,
  maxHeapMb: config.get('PDF_READER_MAX_HEAP_MB', { infer: true }),
});

@Module({
  imports: [TrainersModule],
  controllers: [ReferenceDocumentsController],
  providers: [
    ImportLock,
    ImportLockInterceptor,
    // Loaded once at start, from models/ only (never the network); the API does not start without it.
    { provide: LOCAL_EMBEDDER, useFactory: () => createLocalEmbedder() },
    {
      provide: VECTOR_STORE,
      useFactory: (embedder: LocalEmbedder) => createChromaVectorStore({ embedder }),
      inject: [LOCAL_EMBEDDER],
    },
    {
      provide: DOCUMENT_EXTRACTOR,
      useFactory: (config: ConfigService<AppConfig, true>) =>
        new UnpdfDocumentExtractor(limitsFrom(config)),
      inject: [ConfigService],
    },
    {
      // In the thread of the API for now: the worker of ADR-0005 (second revision of 2026-12-07)
      // replaces this provider, nothing else.
      provide: INDEX_REFERENCE_PAGES,
      useFactory:
        (vectorStore: VectorStore, embedder: LocalEmbedder): IndexReferencePages =>
        (indexing) =>
          indexReferencePages(indexing, {
            vectorStore,
            countPassageTokens: (text) => embedder.countPassageTokens(text),
            limits: DOCUMENT_LIMITS,
          }),
      inject: [VECTOR_STORE, LOCAL_EMBEDDER],
    },
    {
      provide: ImportReferenceDocument,
      useFactory: (
        prisma: PrismaClient,
        extractor: DocumentExtractor,
        vectorStore: VectorStore,
        indexPages: IndexReferencePages,
        config: ConfigService<AppConfig, true>,
      ) =>
        new ImportReferenceDocument(prisma, extractor, vectorStore, indexPages, limitsFrom(config)),
      inject: [
        PrismaClient,
        DOCUMENT_EXTRACTOR,
        VECTOR_STORE,
        INDEX_REFERENCE_PAGES,
        ConfigService,
      ],
    },
  ],
})
export class CourseMaterialsModule {}
