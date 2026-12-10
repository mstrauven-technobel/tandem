// A lesson plan on demand (CA2, CA3): a route that calls the LLM, so it shares the lock of the
// teaching method card (one generation at a time per trainer, whatever its kind).
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  NotFoundException,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type CreatedLessonPlan,
  type LessonPlanRequest,
  LessonPlanRequestSchema,
  type TrainerIdentity,
} from '@tandem/schemas';
import { CurrentTrainer } from '../../identity/decorators.js';
import { CreateLessonPlan } from '../application/create-lesson-plan.js';
import { LlmProviderError } from '../application/llm-provider.js';
import { GENERATION_IN_PROGRESS, llmErrorToHttp } from './generation-errors.js';
import { GenerationLock } from './generation-lock.js';

@Controller('lesson-plans')
export class LessonPlansController {
  private readonly logger = new Logger(LessonPlansController.name);

  constructor(
    @Inject(CreateLessonPlan) private readonly createLessonPlan: CreateLessonPlan,
    @Inject(GenerationLock) private readonly lock: GenerationLock,
  ) {}

  /** 201 with the plan waiting for validation, even with remaining errors: the trainer decides. */
  @Post()
  async create(
    @Body({ schema: LessonPlanRequestSchema }) request: LessonPlanRequest,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<CreatedLessonPlan> {
    if (!this.lock.tryAcquire(trainerId)) {
      throw new HttpException(GENERATION_IN_PROGRESS, HttpStatus.TOO_MANY_REQUESTS, {
        errorCode: GENERATION_IN_PROGRESS,
      });
    }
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
          return { generationId, proposal, settings, remainingErrors };
        }
      }
    } catch (error) {
      if (error instanceof LlmProviderError) throw llmErrorToHttp(error.code);
      throw error;
    } finally {
      // Released however the request ends: answered, refused or failed.
      this.lock.release(trainerId);
    }
  }
}
