// Wiring of teaching-assistant: port → adapter, by token (architecture.md). The use cases have no
// decorator: they are built here, with Prisma (ADR-0007) and the ports.
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@tandem/db';
import type { LocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore, type VectorStore } from '@tandem/vector-store';
import { CompetenciesModule } from '../competencies/competencies.module.js';
import { CompetenciesService } from '../competencies/competencies.service.js';
import type { AppConfig } from '../config/app-config.js';
import { CourseMaterialsModule } from '../course-materials/course-materials.module.js';
import { CourseMaterialsService } from '../course-materials/course-materials.service.js';
import { LOCAL_EMBEDDER } from '../course-materials/course-materials.tokens.js';
import { LearnerGroupsModule } from '../learner-groups/learner-groups.module.js';
import { LearnerGroupsService } from '../learner-groups/learner-groups.service.js';
import { TrainersModule } from '../trainers/trainers.module.js';
import { TrainersService } from '../trainers/trainers.service.js';
import { ApproveGeneration } from './application/generation/approve-generation.js';
import { CreateLessonPlan } from './application/lesson-plan/create-lesson-plan.js';
import { CreateTeachingMethod } from './application/teaching-method/create-teaching-method.js';
import { UpdateLessonPlanContent } from './application/lesson-plan/update-lesson-plan-content.js';
import { UpdateSolutionStatus } from './application/teaching-method/update-solution-status.js';
import { GetGeneration } from './application/generation/get-generation.js';
import { ListGenerations } from './application/generation/list-generations.js';
import { GenerateLessonPlan } from './application/lesson-plan/generate-lesson-plan.js';
import { GenerateTeachingMethod } from './application/teaching-method/generate-teaching-method.js';
import { LLM_PROVIDER, type LlmProvider } from './application/llm-provider.js';
import { createAnthropicLlmProvider } from './infrastructure/anthropic-llm-provider.js';
import { GenerationLock } from './presentation/generation-lock.js';
import { GenerationsController } from './presentation/generations.controller.js';
import { LessonPlansController } from './presentation/lesson-plans.controller.js';
import { ReferenceDocumentCitationsController } from './presentation/reference-document-citations.controller.js';
import { TeachingMethodsController } from './presentation/teaching-methods.controller.js';
import { VECTOR_STORE } from './teaching-assistant.tokens.js';

@Module({
  imports: [TrainersModule, LearnerGroupsModule, CourseMaterialsModule, CompetenciesModule],
  controllers: [
    TeachingMethodsController,
    LessonPlansController,
    GenerationsController,
    ReferenceDocumentCitationsController,
  ],
  providers: [
    // One instance for the API: the lock and the quota of every kind of generation (ADR-0014).
    { provide: GenerationLock, useFactory: () => new GenerationLock(Date.now) },
    {
      provide: UpdateLessonPlanContent,
      useFactory: (prisma: PrismaClient) => new UpdateLessonPlanContent(prisma),
      inject: [PrismaClient],
    },
    {
      provide: GetGeneration,
      useFactory: (prisma: PrismaClient) => new GetGeneration(prisma),
      inject: [PrismaClient],
    },
    {
      provide: ListGenerations,
      useFactory: (prisma: PrismaClient) => new ListGenerations(prisma),
      inject: [PrismaClient],
    },
    {
      provide: ApproveGeneration,
      useFactory: (prisma: PrismaClient) => new ApproveGeneration(prisma),
      inject: [PrismaClient],
    },
    {
      provide: UpdateSolutionStatus,
      useFactory: (prisma: PrismaClient) => new UpdateSolutionStatus(prisma),
      inject: [PrismaClient],
    },
    {
      provide: LLM_PROVIDER,
      // The key and the model come from the validated configuration only (ADR-0001, A02).
      useFactory: (config: ConfigService<AppConfig, true>) =>
        createAnthropicLlmProvider(config.get('ANTHROPIC_API_KEY', { infer: true }), {
          model: config.get('LLM_MODEL', { infer: true }),
          effort: config.get('LLM_EFFORT', { infer: true }),
        }),
      inject: [ConfigService],
    },
    // Its own adapter, on the model course-materials already loaded: never loaded twice.
    {
      provide: VECTOR_STORE,
      useFactory: (embedder: LocalEmbedder) => createChromaVectorStore({ embedder }),
      inject: [LOCAL_EMBEDDER],
    },
    {
      provide: GenerateTeachingMethod,
      useFactory: (llm: LlmProvider) => new GenerateTeachingMethod(llm),
      inject: [LLM_PROVIDER],
    },
    {
      provide: CreateTeachingMethod,
      useFactory: (
        prisma: PrismaClient,
        trainers: TrainersService,
        groups: LearnerGroupsService,
        materials: CourseMaterialsService,
        competencies: CompetenciesService,
        vectorStore: VectorStore,
        generate: GenerateTeachingMethod,
      ) =>
        new CreateTeachingMethod(
          prisma,
          trainers,
          groups,
          materials,
          competencies,
          vectorStore,
          generate,
        ),
      inject: [
        PrismaClient,
        TrainersService,
        LearnerGroupsService,
        CourseMaterialsService,
        CompetenciesService,
        VECTOR_STORE,
        GenerateTeachingMethod,
      ],
    },
    {
      provide: GenerateLessonPlan,
      useFactory: (llm: LlmProvider) => new GenerateLessonPlan(llm),
      inject: [LLM_PROVIDER],
    },
    {
      provide: CreateLessonPlan,
      useFactory: (
        prisma: PrismaClient,
        trainers: TrainersService,
        groups: LearnerGroupsService,
        materials: CourseMaterialsService,
        generate: GenerateLessonPlan,
      ) => new CreateLessonPlan(prisma, trainers, groups, materials, generate),
      inject: [
        PrismaClient,
        TrainersService,
        LearnerGroupsService,
        CourseMaterialsService,
        GenerateLessonPlan,
      ],
    },
  ],
})
export class TeachingAssistantModule {}
