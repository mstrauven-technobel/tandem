// Import of a reference document (ADR-0005): one PDF, received in memory, never written to disk.
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfidentialitySchema, TrainingCodeSchema } from '@tandem/schemas';
import { removeInvisibleCharacters } from '@tandem/untrusted-content';
import { z } from 'zod';
import { CurrentTrainer } from '../../identity/decorators.js';
import type { TrainerIdentity } from '../../identity/identity-provider.js';
import { TrainersService } from '../../trainers/trainers.service.js';
import {
  ImportReferenceDocument,
  type ReferenceDocumentImportResult,
} from '../application/import-reference-document.js';
import { DOCUMENT_LIMITS, DocumentExtractionError } from '../domain/document-extraction.js';
import { TRAINING_NOT_TAUGHT, toHttpException } from './import-errors.js';
import { ImportLockInterceptor } from './import-lock.interceptor.js';

/** The fields sent with the file. A training the schemas do not know is refused here. */
const ImportReferenceDocumentBody = z.strictObject({
  // The title goes into the embedded text with the chunks: cleaned like them (ADR-0005).
  title: z.string().transform(removeInvisibleCharacters).pipe(z.string().trim().min(1).max(200)),
  trainingCode: TrainingCodeSchema,
  confidentiality: ConfidentialitySchema,
  // The trainer attests the PDF holds no personal data (ADR-0005, revision of 2026-12-07). A
  // multipart field is text: the checkbox of the form sends "true". Required, never stored.
  containsNoPersonalData: z.literal('true'),
});

/**
 * V1: every document belongs to Technobel. In V3, the organization of the current trainer (SSO);
 * never a value sent by the client, as the ChromaDB filters rely on it (LLM08).
 */
const V1_OWNER = 'TECHNOBEL';

/** The file as multer keeps it in memory: only its bytes are used. */
interface UploadedPdf {
  buffer: Uint8Array;
}

/** The part of the Express response used here. */
interface StatusResponse {
  status(code: number): unknown;
}

@Controller('reference-documents')
export class ReferenceDocumentsController {
  private readonly logger = new Logger(ReferenceDocumentsController.name);

  constructor(
    @Inject(ImportReferenceDocument) private readonly importer: ImportReferenceDocument,
    @Inject(TrainersService) private readonly trainers: TrainersService,
  ) {}

  @Post()
  @UseInterceptors(
    // First: the lock, before anything is read.
    ImportLockInterceptor,
    // Kept in memory (no `dest`), and stopped as soon as it is too large: multer counts the bytes
    // while they arrive, before the whole file is read.
    FileInterceptor('file', {
      limits: { fileSize: DOCUMENT_LIMITS.maxBytes, files: 1, fields: 4, fieldSize: 1024 },
    }),
  )
  async import(
    @UploadedFile() file: UploadedPdf | undefined,
    @Body({ schema: ImportReferenceDocumentBody })
    body: z.infer<typeof ImportReferenceDocumentBody>,
    @CurrentTrainer() trainer: TrainerIdentity,
    @Res({ passthrough: true }) response: StatusResponse,
  ): Promise<ReferenceDocumentImportResult> {
    if (!file) throw new BadRequestException();
    // A trainer only adds documents to the trainings they teach (A01), before any reading.
    if (!(await this.trainers.teaches(trainer.trainerId, body.trainingCode))) {
      throw new ForbiddenException(TRAINING_NOT_TAUGHT, { errorCode: TRAINING_NOT_TAUGHT });
    }

    try {
      const result = await this.importer.execute({
        file: file.buffer,
        title: body.title,
        trainingCode: body.trainingCode,
        confidentiality: body.confidentiality,
        owner: V1_OWNER,
      });
      // Nothing new for a file already indexed: 200, not 201.
      response.status(result.status === 'ALREADY_INDEXED' ? HttpStatus.OK : HttpStatus.CREATED);
      // A09: who imported what, never the title nor the text.
      this.logger.log(
        `Reference document ${result.documentId} ${result.status} by trainer ${trainer.trainerId}`,
      );
      return result;
    } catch (error) {
      if (error instanceof DocumentExtractionError) throw toHttpException(error);
      throw error;
    }
  }
}
