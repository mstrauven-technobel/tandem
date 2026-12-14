// A lesson plan on demand (CA2, CA3): a route that calls the LLM, so it shares the lock of the
// teaching method card (one generation at a time per trainer, whatever its kind).
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  HttpException,
  Header,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
  Put,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type CreatedLessonPlan,
  type LessonPlanProposal,
  LessonPlanProposalSchema,
  type LessonPlanRequest,
  LessonPlanRequestSchema,
  type TrainerIdentity,
} from '@tandem/schemas';
import { z } from 'zod';
import { CurrentTrainer } from '../../identity/decorators.js';
import { CreateLessonPlan } from '../application/lesson-plan/create-lesson-plan.js';
import { EditLessonPlan } from '../application/lesson-plan/edit-lesson-plan.js';
import { CourseMaterialsUnavailableError } from '../../course-materials/application/course-material-search.js';
import { LlmProviderError } from '../application/llm-provider.js';
import {
  courseMaterialsUnavailable,
  GENERATION_NOT_PENDING,
  llmErrorToHttp,
  tooManyGenerations,
} from './generation-errors.js';

const FRAME_CHANGED = 'FRAME_CHANGED';
import { GenerationLock } from './generation-lock.js';

@Controller('lesson-plans')
export class LessonPlansController {
  private readonly logger = new Logger(LessonPlansController.name);

  constructor(
    @Inject(CreateLessonPlan) private readonly createLessonPlan: CreateLessonPlan,
    @Inject(EditLessonPlan) private readonly editLessonPlan: EditLessonPlan,
    @Inject(GenerationLock) private readonly lock: GenerationLock,
  ) {}

  /** 201 with the plan waiting for validation, even with remaining errors: the trainer decides. */
  @Post()
  async create(
    @Body({ schema: LessonPlanRequestSchema }) request: LessonPlanRequest,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<CreatedLessonPlan> {
    const access = this.lock.tryAcquire(trainerId);
    if (access !== 'GRANTED') throw tooManyGenerations(access);
    try {
      const result = await this.createLessonPlan.execute(trainerId, request);
      switch (result.status) {
        case 'TRAINING_NOT_TAUGHT':
          throw new ForbiddenException(result.status, { errorCode: result.status });
        // Not found, whether it does not exist or is not the trainer's (A01).
        case 'GROUP_NOT_FOUND':
          throw new NotFoundException(result.status, { errorCode: result.status });
        // Each value passed the pipe, but together with the preferences they do not fit in a day.
        case 'INVALID_SETTINGS':
          throw new BadRequestException(result.status, { errorCode: result.status });
        case 'NO_EXCERPT':
          throw new UnprocessableEntityException(result.status, { errorCode: result.status });
        case 'CREATED': {
          const { generationId, proposal, settings, remainingErrors } = result;
          // A09: who generated what, never the notion, the prompt nor the plan.
          this.logger.log(
            `Lesson plan ${generationId} by trainer ${trainerId}, ${remainingErrors.length} remaining error(s)`,
          );
          // The LLM was called: counted in the quota (ADR-0014).
          this.lock.recordGeneration(trainerId);
          return { generationId, proposal, settings, remainingErrors };
        }
      }
    } catch (error) {
      // Only the refusals known to come before the LLM cost nothing: anything else may have called
      // it, a failed save included (ADR-0014, revision of 2026-12-14).
      if (error instanceof HttpException) throw error;
      if (error instanceof CourseMaterialsUnavailableError) throw courseMaterialsUnavailable();
      this.lock.recordGeneration(trainerId);
      if (error instanceof LlmProviderError) throw llmErrorToHttp(error.code);
      throw error;
    } finally {
      // Released however the request ends: answered, refused or failed.
      this.lock.release(trainerId);
    }
  }

  /**
   * The trainer's edit before validation: texts and durations only, revalidated by Zod (the pipe)
   * and the rules of the plan. No LLM call, so no lock. Answers the plan as `POST` does, with its
   * remaining errors computed again.
   */
  @Put(':generationId/content')
  @Header('Cache-Control', 'no-store')
  async editContent(
    @Param('generationId', { schema: z.uuid() }) generationId: string,
    @Body({ schema: LessonPlanProposalSchema }) proposal: LessonPlanProposal,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<CreatedLessonPlan> {
    const result = await this.editLessonPlan.execute(trainerId, generationId, proposal);
    switch (result.status) {
      case 'NOT_FOUND':
        throw new NotFoundException();
      case 'NOT_PENDING':
        throw new ConflictException(GENERATION_NOT_PENDING, { errorCode: GENERATION_NOT_PENDING });
      case 'FRAME_CHANGED':
        throw new UnprocessableEntityException(FRAME_CHANGED, { errorCode: FRAME_CHANGED });
      case 'EDITED':
        // A09: ids and counts, never the plan.
        this.logger.log(
          `Lesson plan ${generationId} edited by trainer ${trainerId}, ${result.plan.remainingErrors.length} remaining error(s)`,
        );
        return result.plan;
    }
  }
}
