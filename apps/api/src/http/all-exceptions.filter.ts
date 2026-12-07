// Every error leaves the API as a status code, plus a closed error code when the code set one:
// never a message, a stack or a validation detail (OWASP A05). The server log keeps the type of the
// error and where it happened, not its message, which may carry data (a Prisma error prints the
// values it was given).
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

interface ErrorBody {
  statusCode: number;
  /** A closed code set by Tandem (`NOT_A_PDF`…), so that the front can tell the trainer why. */
  errorCode?: string;
}

/**
 * The type of the error and its stack frames (`    at …`), nothing else: a message may span
 * several lines (a Prisma error starts with a line break and copies its arguments).
 */
const describeWithoutMessage = (error: unknown): string =>
  error instanceof Error
    ? [
        error.name,
        ...(error.stack?.split('\n').filter((line) => line.trimStart().startsWith('at ')) ?? []),
      ].join('\n')
    : typeof error;

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(@Inject(HttpAdapterHost) private readonly adapterHost: HttpAdapterHost) {}

  catch(error: unknown, host: ArgumentsHost): void {
    const status =
      error instanceof HttpException ? error.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    // A client error is expected and says nothing about the server: only the others are logged.
    if (status >= 500) this.logger.error(describeWithoutMessage(error));

    const body: ErrorBody = { statusCode: status };
    if (error instanceof HttpException && error.errorCode !== undefined) {
      body.errorCode = error.errorCode;
    }
    const { httpAdapter } = this.adapterHost;
    httpAdapter.reply(host.switchToHttp().getResponse(), body, status);
  }
}
