// The generations that cite a reference document, shown before its deletion (ADR-0005, n° 23).
// Here and not in course-materials: the generations belong to this module, which already depends
// on course-materials (the reverse would be a cycle).
import { Controller, Get, Header, Inject, NotFoundException, Param } from '@nestjs/common';
import type { ReferenceDocumentCitations, TrainerIdentity } from '@tandem/schemas';
import { z } from 'zod';
import { CourseMaterialsService } from '../../course-materials/course-materials.service.js';
import { CurrentTrainer } from '../../identity/decorators.js';
import { TrainersService } from '../../trainers/trainers.service.js';
import { ListGenerations } from '../application/generation/list-generations.js';

@Controller('reference-documents')
export class ReferenceDocumentCitationsController {
  constructor(
    @Inject(ListGenerations) private readonly generations: ListGenerations,
    @Inject(CourseMaterialsService) private readonly materials: CourseMaterialsService,
    @Inject(TrainersService) private readonly trainers: TrainersService,
  ) {}

  /**
   * 404 for a document unknown, deleted or of a training the trainer does not teach: the number
   * of the others' generations is told only to those who may delete the document.
   */
  @Get(':documentId/citations')
  @Header('Cache-Control', 'no-store')
  async listCitations(
    @Param('documentId', { schema: z.uuid() }) documentId: string,
    @CurrentTrainer() { trainerId }: TrainerIdentity,
  ): Promise<ReferenceDocumentCitations> {
    const trainingCode = await this.materials.getActiveDocumentTraining(documentId);
    if (trainingCode === null || !(await this.trainers.teaches(trainerId, trainingCode))) {
      throw new NotFoundException();
    }
    return this.generations.listCitingDocument(trainerId, documentId);
  }
}
