// The refusals of a generation as HTTP answers: the status tells the kind of refusal, the closed
// code tells the front which message to show. Never a message, nor text of the LLM (OWASP A05).
import { HttpException, HttpStatus } from '@nestjs/common';
import type { LlmProviderErrorCode } from '../application/llm-provider.js';

/** Another generation of this trainer is running: they try again once it is done. */
export const GENERATION_IN_PROGRESS = 'GENERATION_IN_PROGRESS';
/** The generation is no longer waiting for the trainer: already approved or rejected (409). */
export const GENERATION_NOT_PENDING = 'GENERATION_NOT_PENDING';

const LLM_STATUS_OF: Record<LlmProviderErrorCode, HttpStatus> = {
  // The request was understood, the model declined it: asking again the same way changes nothing.
  REFUSED: HttpStatus.UNPROCESSABLE_ENTITY,
  // The model answered, but not usably: a fault of the service behind, not of the request.
  TRUNCATED: HttpStatus.BAD_GATEWAY,
  INVALID_OUTPUT: HttpStatus.BAD_GATEWAY,
  UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
};

export const llmErrorToHttp = (code: LlmProviderErrorCode): HttpException =>
  new HttpException(`LLM_${code}`, LLM_STATUS_OF[code], { errorCode: `LLM_${code}` });
