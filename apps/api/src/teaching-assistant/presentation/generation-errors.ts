// The refusals of a generation as HTTP answers: the status tells the kind of refusal, the closed
// code tells the front which message to show. Never a message, nor text of the LLM (OWASP A05).
import { HttpException, HttpStatus } from '@nestjs/common';
import type { LlmProviderErrorCode } from '../application/llm-provider.js';

/** Another generation of this trainer is running: they try again once it is done. */
export const GENERATION_IN_PROGRESS = 'GENERATION_IN_PROGRESS';
/**
 * Too many generations in the last hour, for this trainer or for the API (ADR-0014): one code for
 * both, and no number nor date in the answer.
 */
export const GENERATION_QUOTA_REACHED = 'GENERATION_QUOTA_REACHED';
/** The generation is no longer waiting for the trainer: already approved or rejected (409). */
export const GENERATION_NOT_PENDING = 'GENERATION_NOT_PENDING';
/** A solution of the card is not checked yet: the trainer checks each one before (409). */
export const SOLUTIONS_TO_VERIFY = 'SOLUTIONS_TO_VERIFY';
/** The card has no exercise at this position (404). */
export const EXERCISE_NOT_FOUND = 'EXERCISE_NOT_FOUND';

/** A generation refused by the lock or the quota (ADR-0014): 429, the trainer tries again later. */
export const tooManyGenerations = (
  code: typeof GENERATION_IN_PROGRESS | typeof GENERATION_QUOTA_REACHED,
): HttpException => new HttpException(code, HttpStatus.TOO_MANY_REQUESTS, { errorCode: code });

/** The MCP server is stopped, too slow or failing (n° 20): try again once it runs. */
export const courseMaterialsUnavailable = (): HttpException =>
  new HttpException('COURSE_MATERIALS_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE, {
    errorCode: 'COURSE_MATERIALS_UNAVAILABLE',
  });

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
