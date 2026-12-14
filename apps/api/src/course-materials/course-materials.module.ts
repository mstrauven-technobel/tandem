// Wiring of course-materials: port → adapter, by token (architecture.md). The use case has no
// decorator: it is built here, with Prisma (ADR-0007) and the limits of the configuration.
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@tandem/db';
import { createLocalEmbedder, type LocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore, type VectorStore } from '@tandem/vector-store';
import type { AppConfig } from '../config/app-config.js';
import { COURSE_MATERIAL_SEARCH } from './application/course-material-search.js';
import { DOCUMENT_EXTRACTOR, type DocumentExtractor } from './application/document-extractor.js';
import { ImportReferenceDocument } from './application/import-reference-document.js';
import { ListReferenceDocuments } from './application/list-reference-documents.js';
import { WithdrawReferenceDocument } from './application/withdraw-reference-document.js';
import {
  INDEX_REFERENCE_PAGES,
  type IndexReferencePages,
} from './application/index-reference-pages.js';
import { CourseMaterialsService } from './course-materials.service.js';
import { LOCAL_EMBEDDER, VECTOR_STORE } from './course-materials.tokens.js';
import { DOCUMENT_LIMITS, type DocumentLimits } from './domain/document-extraction.js';
import { indexInWorker } from './infrastructure/index-in-worker.js';
import { McpCourseMaterialSearch } from './infrastructure/mcp-client/mcp-course-material-search.js';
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
    CourseMaterialsService,
    ImportLock,
    ImportLockInterceptor,
    // Loaded once at start, from models/ only (never the network); the API does not start without it.
    { provide: LOCAL_EMBEDDER, useFactory: () => createLocalEmbedder() },
    {
      provide: VECTOR_STORE,
      useFactory: (embedder: LocalEmbedder) => createChromaVectorStore({ embedder }),
      inject: [LOCAL_EMBEDDER],
    },
    // The materials are read through the MCP server, like any other client (n° 20).
    {
      provide: COURSE_MATERIAL_SEARCH,
      useFactory: (config: ConfigService<AppConfig, true>) =>
        new McpCourseMaterialSearch({
          url: config.get('MCP_SERVER_URL', { infer: true }),
          token: config.get('MCP_SERVER_TOKEN', { infer: true }),
        }),
      inject: [ConfigService],
    },
    {
      provide: DOCUMENT_EXTRACTOR,
      useFactory: (config: ConfigService<AppConfig, true>) =>
        new UnpdfDocumentExtractor(limitsFrom(config)),
      inject: [ConfigService],
    },
    // In a worker per import (ADR-0005, second revision of 2026-12-07): the API stays free meanwhile.
    { provide: INDEX_REFERENCE_PAGES, useValue: indexInWorker({ limits: DOCUMENT_LIMITS }) },
    {
      provide: ListReferenceDocuments,
      useFactory: (prisma: PrismaClient) => new ListReferenceDocuments(prisma),
      inject: [PrismaClient],
    },
    {
      provide: WithdrawReferenceDocument,
      useFactory: (prisma: PrismaClient, vectorStore: VectorStore) =>
        new WithdrawReferenceDocument(prisma, vectorStore),
      inject: [PrismaClient, VECTOR_STORE],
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
  // The embedding model too: teaching-assistant builds its own VectorStore on it (one load).
  exports: [CourseMaterialsService, LOCAL_EMBEDDER],
})
export class CourseMaterialsModule {}
