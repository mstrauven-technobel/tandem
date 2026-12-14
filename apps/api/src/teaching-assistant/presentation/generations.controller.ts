// The trainer's generations, whatever their kind (ADR-0006): read them again, validate one.
import {
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import type {
  ApprovedGeneration,
  GenerationDetail,
  GenerationSummary,
  SolutionStatusChange,
  TrainerIdentity,
} from '@tandem/schemas';
import { SolutionStatusChangeSchema } from '@tandem/schemas';
import { z } from 'zod';
import { CurrentTrainer } from '../../identity/decorators.js';
import { ApproveGeneration } from '../application/generation/approve-generation.js';
import { GetGeneration } from '../application/generation/get-generation.js';
import { ListGenerations } from '../application/generation/list-generations.js';
import { UpdateSolutionStatus } from '../application/teaching-method/update-solution-status.js';
import {
  EXERCISE_NOT_FOUND,
  GENERATION_NOT_PENDING,
  SOLUTIONS_TO_VERIFY,
} from './generation-errors.js';

@Controller('generations')
export class GenerationsController {
  private readonly logger = new Logger(GenerationsController.name);

  constructor(
    @Inject(ApproveGeneration) private readonly approveGeneration: ApproveGeneration,
    @Inject(GetGeneration) private readonly getGeneration: GetGeneration,
    @Inject(ListGenerations) private readonly listGenerations: ListGenerations,
    @Inject(UpdateSolutionStatus) private readonly updateSolutionStatus: UpdateSolutionStatus,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentTrainer() { trainerId }: TrainerIdentity): Promise<GenerationSummary[]> {
    return this.listGenerations.listForTrainer(trainerId);
  }

  /** Another trainer's generation answers 404, like one that does not exist: nothing is revealed. */
  @Get(':generationId')
  @Header('Cache-Control', 'no-store')
  async get(
    @Param('generationId', { schema: z.uuid() }) generationId: string,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<GenerationDetail> {
    const generation = await this.getGeneration.execute(trainerId, generationId);
    if (!generation) throw new NotFoundException();
    return generation;
  }

  /**
   * 200, not 201: nothing is created, the generation changes status. Remaining errors do not
   * prevent it: the trainer decides (V1 rule). A solution not checked yet does (409).
   */
  @Post(':generationId/approve')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async approve(
    @Param('generationId', { schema: z.uuid() }) generationId: string,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<ApprovedGeneration> {
    const result = await this.approveGeneration.execute(trainerId, generationId);
    switch (result.status) {
      case 'NOT_FOUND':
        throw new NotFoundException();
      case 'NOT_PENDING':
        throw new ConflictException(GENERATION_NOT_PENDING, { errorCode: GENERATION_NOT_PENDING });
      case 'SOLUTIONS_TO_VERIFY':
        throw new ConflictException(SOLUTIONS_TO_VERIFY, { errorCode: SOLUTIONS_TO_VERIFY });
      case 'APPROVED':
        // A09: ids only.
        this.logger.log(`Generation ${generationId} approved by trainer ${trainerId}`);
        return {
          generationId,
          status: 'APPROVED',
          validatedAt: result.validatedAt.toISOString(),
        };
    }
  }

  /** 204: the front already shows the box it ticked. `exerciseNumber` counts from 1. */
  @Put(':generationId/exercises/:exerciseNumber/solution-status')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateExerciseSolutionStatus(
    @Param('generationId', { schema: z.uuid() }) generationId: string,
    @Param('exerciseNumber', { schema: z.coerce.number().int().min(1) }) exerciseNumber: number,
    @Body({ schema: SolutionStatusChangeSchema }) { solutionStatus }: SolutionStatusChange,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<void> {
    const result = await this.updateSolutionStatus.execute(
      trainerId,
      generationId,
      exerciseNumber,
      solutionStatus,
    );
    switch (result.status) {
      case 'NOT_FOUND':
        throw new NotFoundException();
      case 'EXERCISE_NOT_FOUND':
        throw new NotFoundException(EXERCISE_NOT_FOUND, { errorCode: EXERCISE_NOT_FOUND });
      case 'NOT_PENDING':
        throw new ConflictException(GENERATION_NOT_PENDING, { errorCode: GENERATION_NOT_PENDING });
      case 'UPDATED':
        // A09: ids only.
        this.logger.log(
          `Solution ${exerciseNumber} of generation ${generationId} set ${solutionStatus} by trainer ${trainerId}`,
        );
    }
  }
}
