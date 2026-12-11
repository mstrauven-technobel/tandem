// The trainer's generations, whatever their kind (ADR-0006): read them again, validate one.
import {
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
} from '@nestjs/common';
import type {
  ApprovedGeneration,
  GenerationDetail,
  GenerationSummary,
  TrainerIdentity,
} from '@tandem/schemas';
import { z } from 'zod';
import { CurrentTrainer } from '../../identity/decorators.js';
import { ApproveGeneration } from '../application/approve-generation.js';
import { ReadGenerations } from '../application/read-generations.js';
import { GENERATION_NOT_PENDING } from './generation-errors.js';

@Controller('generations')
export class GenerationsController {
  private readonly logger = new Logger(GenerationsController.name);

  constructor(
    @Inject(ApproveGeneration) private readonly approveGeneration: ApproveGeneration,
    @Inject(ReadGenerations) private readonly generations: ReadGenerations,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentTrainer() { trainerId }: TrainerIdentity): Promise<GenerationSummary[]> {
    return this.generations.list(trainerId);
  }

  /** Another trainer's generation answers 404, like one that does not exist: nothing is revealed. */
  @Get(':generationId')
  @Header('Cache-Control', 'no-store')
  async findOne(
    @Param('generationId', { schema: z.uuid() }) generationId: string,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<GenerationDetail> {
    const generation = await this.generations.findOne(trainerId, generationId);
    if (!generation) throw new NotFoundException();
    return generation;
  }

  /**
   * 200, not 201: nothing is created, the generation changes status. Remaining errors do not
   * prevent it: the trainer decides (V1 rule), and the print keeps the list of them.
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
}
