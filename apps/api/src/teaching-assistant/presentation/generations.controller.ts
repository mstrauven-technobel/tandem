// What the trainer does with a generation once shown, whatever its kind (ADR-0006): validate it.
import {
  ConflictException,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import type { ApprovedGeneration, TrainerIdentity } from '@tandem/schemas';
import { z } from 'zod';
import { CurrentTrainer } from '../../identity/decorators.js';
import { ApproveGeneration } from '../application/approve-generation.js';
import { GENERATION_NOT_PENDING } from './generation-errors.js';

@Controller('generations')
export class GenerationsController {
  private readonly logger = new Logger(GenerationsController.name);

  constructor(@Inject(ApproveGeneration) private readonly approveGeneration: ApproveGeneration) {}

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
