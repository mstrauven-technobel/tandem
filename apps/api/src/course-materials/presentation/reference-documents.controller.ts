// Import of a reference document (ADR-0005): one PDF, received in memory, never written to disk.
import {
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfidentialitySchema, TrainingCodeSchema } from '@tandem/schemas';
import { z } from 'zod';
import { CurrentTrainer } from '../../identity/decorators.js';
import type { TrainerIdentity } from '../../identity/identity-provider.js';
import {
  ImportReferenceDocument,
  type ReferenceDocumentImportResult,
} from '../application/import-reference-document.js';
import { DOCUMENT_LIMITS, DocumentExtractionError } from '../domain/document-extraction.js';
import { IMPORT_IN_PROGRESS, toHttpException } from './import-errors.js';

/** The fields sent with the file. A training the schemas do not know is refused here. */
const ImportReferenceDocumentBody = z.strictObject({
  title: z.string().trim().min(1).max(200),
  trainingCode: TrainingCodeSchema,
  confidentiality: ConfidentialitySchema,
});

/**
 * V1: every document belongs to Technobel. In V3, the organization of the current trainer (SSO);
 * never a value sent by the client, as the ChromaDB filters rely on it (LLM08).
 */
const V1_OWNER = 'TECHNOBEL';

/** The part of the Express response used here, without depending on Express types. */
interface StatusResponse {
  status(code: number): unknown;
}

@Controller('reference-documents')
export class ReferenceDocumentsController {
  private readonly logger = new Logger(ReferenceDocumentsController.name);
  /**
   * One import at a time for the whole API (ADR-0005): the PDF reader and the embeddings use the
   * CPU and the memory of the machine. A flag is enough: Node runs one request handler at a time
   * between two `await`.
   */
  private importing = false;

  constructor(
    @Inject(ImportReferenceDocument) private readonly importer: ImportReferenceDocument,
  ) {}

  @Post()
  @UseInterceptors(
    // Kept in memory (no `dest`), and stopped as soon as it is too large: multer counts the bytes
    // while they arrive, before the whole file is read.
    FileInterceptor('file', {
      limits: { fileSize: DOCUMENT_LIMITS.maxBytes, files: 1, fields: 3, fieldSize: 1024 },
    }),
  )
  async import(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body({ schema: ImportReferenceDocumentBody })
    body: z.infer<typeof ImportReferenceDocumentBody>,
    @CurrentTrainer() trainer: TrainerIdentity,
    @Res({ passthrough: true }) response: StatusResponse,
  ): Promise<ReferenceDocumentImportResult> {
    if (!file) throw new BadRequestException();
    if (this.importing) {
      throw new HttpException(IMPORT_IN_PROGRESS, HttpStatus.TOO_MANY_REQUESTS, {
        errorCode: IMPORT_IN_PROGRESS,
      });
    }

    this.importing = true;
    try {
      const result = await this.importer.execute({ file: file.buffer, ...body, owner: V1_OWNER });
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
    } finally {
      this.importing = false;
    }
  }
}
