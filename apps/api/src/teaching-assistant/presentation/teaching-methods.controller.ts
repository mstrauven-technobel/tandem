// A teaching method card on demand (CA1): the route that calls the LLM, so the one that costs.
import {
  Body,
  Controller,
  ForbiddenException,
  HttpException,
  Inject,
  Logger,
  NotFoundException,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type CreatedTeachingMethod,
  type TeachingMethodRequest,
  TeachingMethodRequestSchema,
  type TrainerIdentity,
} from '@tandem/schemas';
import { CurrentTrainer } from '../../identity/decorators.js';
import { CreateTeachingMethod } from '../application/teaching-method/create-teaching-method.js';
import { CourseMaterialsUnavailableError } from '../../course-materials/application/course-material-search.js';
import { LlmProviderError } from '../application/llm-provider.js';
import {
  courseMaterialsUnavailable,
  llmErrorToHttp,
  tooManyGenerations,
} from './generation-errors.js';
import { GenerationLock } from './generation-lock.js';

@Controller('teaching-methods')
export class TeachingMethodsController {
  private readonly logger = new Logger(TeachingMethodsController.name);

  constructor(
    @Inject(CreateTeachingMethod) private readonly createTeachingMethod: CreateTeachingMethod,
    @Inject(GenerationLock) private readonly lock: GenerationLock,
  ) {}

  /** 201 with the card waiting for validation, even with remaining errors: the trainer decides. */
  @Post()
  async create(
    @Body({ schema: TeachingMethodRequestSchema }) request: TeachingMethodRequest,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<CreatedTeachingMethod> {
    const access = this.lock.tryAcquire(trainerId);
    if (access !== 'GRANTED') throw tooManyGenerations(access);
    try {
      const result = await this.createTeachingMethod.execute(trainerId, request);
      switch (result.status) {
        case 'TRAINING_NOT_TAUGHT':
          throw new ForbiddenException(result.status, { errorCode: result.status });
        // Not found, whether it does not exist or is not the trainer's (A01).
        case 'GROUP_NOT_FOUND':
        case 'DOCUMENT_NOT_FOUND':
        case 'COMPETENCY_NOT_FOUND':
          throw new NotFoundException(result.status, { errorCode: result.status });
        case 'NO_METHOD':
        case 'NO_EXCERPT':
          throw new UnprocessableEntityException(result.status, { errorCode: result.status });
        case 'CREATED': {
          const { generationId, proposal, remainingErrors } = result;
          // A09: who generated what, never the notion, the prompt nor the card.
          this.logger.log(
            `Teaching method ${generationId} by trainer ${trainerId}, ${remainingErrors.length} remaining error(s)`,
          );
          // The LLM was called: counted in the quota (ADR-0014).
          this.lock.recordGeneration(trainerId);
          return { generationId, proposal, remainingErrors };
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
}
