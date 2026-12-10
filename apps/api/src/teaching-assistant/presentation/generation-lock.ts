import { Injectable } from '@nestjs/common';

/**
 * One generation at a time per trainer (OWASP LLM10): a second request while one runs is refused,
 * so that a trainer never costs more than one correction loop (at most 4 calls) at once.
 * A set is enough: Node runs one request handler at a time between two `await`, so two requests
 * cannot both see a trainer free. One instance for the API (a provider of the module).
 */
@Injectable()
export class GenerationLock {
  private readonly running = new Set<string>();

  tryAcquire(trainerId: string): boolean {
    if (this.running.has(trainerId)) return false;
    this.running.add(trainerId);
    return true;
  }

  release(trainerId: string): void {
    this.running.delete(trainerId);
  }
}
