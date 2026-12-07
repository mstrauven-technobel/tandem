// One import at a time for the whole API (ADR-0005): the PDF reader and the embeddings use the CPU
// and the memory of the machine. Declared before FileInterceptor, so that the lock is taken before
// multer reads anything: a refused request never has its file read (ADR-0009).
import {
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { catchError, finalize, type Observable, throwError } from 'rxjs';
import { DocumentExtractionError } from '../domain/document-extraction.js';
import { IMPORT_IN_PROGRESS, toHttpException } from './import-errors.js';

/**
 * A flag is enough: Node runs one request handler at a time between two `await`, so two requests
 * cannot both see it free. One instance for the API (a provider of the module).
 */
@Injectable()
export class ImportLock {
  private taken = false;

  tryAcquire(): boolean {
    if (this.taken) return false;
    this.taken = true;
    return true;
  }

  release(): void {
    this.taken = false;
  }
}

@Injectable()
export class ImportLockInterceptor implements NestInterceptor {
  constructor(@Inject(ImportLock) private readonly lock: ImportLock) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!this.lock.tryAcquire()) {
      throw new HttpException(IMPORT_IN_PROGRESS, HttpStatus.TOO_MANY_REQUESTS, {
        errorCode: IMPORT_IN_PROGRESS,
      });
    }
    return next.handle().pipe(
      // Multer stops a file over the limit while it arrives: the same closed code as the check
      // of the use case, so that the front has one answer for one rule.
      catchError((error: unknown) =>
        throwError(() =>
          error instanceof PayloadTooLargeException
            ? toHttpException(new DocumentExtractionError('FILE_TOO_LARGE'))
            : error,
        ),
      ),
      // Released however the request ends: answered, refused or failed.
      finalize(() => this.lock.release()),
    );
  }
}
