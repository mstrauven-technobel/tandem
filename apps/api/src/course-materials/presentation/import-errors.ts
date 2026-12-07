// The closed codes of the import (ADR-0005) as HTTP answers: the status tells the kind of refusal,
// the code tells the front which message to show. Never the message of an error nor a part of the
// file (OWASP A05).
import { HttpException, HttpStatus } from '@nestjs/common';
import type {
  DocumentExtractionError,
  DocumentExtractionErrorCode,
} from '../domain/document-extraction.js';

const STATUS_OF: Record<DocumentExtractionErrorCode, HttpStatus> = {
  NOT_A_PDF: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
  FILE_TOO_LARGE: HttpStatus.PAYLOAD_TOO_LARGE,
  // A real PDF that Tandem will not index: the request was understood, the file is refused.
  TOO_MANY_PAGES: HttpStatus.UNPROCESSABLE_ENTITY,
  TOO_MUCH_TEXT: HttpStatus.UNPROCESSABLE_ENTITY,
  ENCRYPTED: HttpStatus.UNPROCESSABLE_ENTITY,
  COPY_NOT_ALLOWED: HttpStatus.UNPROCESSABLE_ENTITY,
  NO_TEXT: HttpStatus.UNPROCESSABLE_ENTITY,
  TIMEOUT: HttpStatus.UNPROCESSABLE_ENTITY,
};

export const toHttpException = ({ code }: DocumentExtractionError): HttpException =>
  new HttpException(code, STATUS_OF[code], { errorCode: code });

/** Another import is running: the trainer tries again in a moment (ADR-0005, one at a time). */
export const IMPORT_IN_PROGRESS = 'IMPORT_IN_PROGRESS';

/** The training is not one the current trainer teaches (A01). */
export const TRAINING_NOT_TAUGHT = 'TRAINING_NOT_TAUGHT';
