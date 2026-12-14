import { Logger } from '@nestjs/common';
import { GENERATION_IN_PROGRESS, GENERATION_QUOTA_REACHED } from './generation-errors.js';

/** Starting values (ADR-0014): a hypothesis to adjust once measured, without a new ADR. */
export const MAX_GENERATIONS_PER_TRAINER_PER_HOUR = 20;
export const MAX_GENERATIONS_PER_HOUR = 100;
export const QUOTA_WINDOW_MS = 60 * 60 * 1000;

interface GenerationQuota {
  perTrainer: number;
  /** For the whole API: opening a session per fictitious trainer does not multiply it. */
  total: number;
  windowMs: number;
}

const GENERATION_QUOTA: GenerationQuota = {
  perTrainer: MAX_GENERATIONS_PER_TRAINER_PER_HOUR,
  total: MAX_GENERATIONS_PER_HOUR,
  windowMs: QUOTA_WINDOW_MS,
};

/** `GRANTED`, or the closed code of the refusal (429). */
type GenerationAccess = 'GRANTED' | typeof GENERATION_IN_PROGRESS | typeof GENERATION_QUOTA_REACHED;

/**
 * Bounds what a trainer costs (OWASP LLM10, ADR-0014): one generation at a time, and at most
 * `perTrainer` per sliding window, `total` for the API. A set and arrays are enough: Node runs one
 * request handler at a time between two `await`, so two requests cannot both see a trainer free.
 * In memory, one instance for the API: a restart starts the counts again (accepted in V1).
 */
export class GenerationLock {
  private readonly logger = new Logger(GenerationLock.name);
  private readonly running = new Set<string>();
  /** When each generation of the window was counted, per trainer and for the API. */
  private readonly recentByTrainer = new Map<string, number[]>();
  private recentForApi: number[] = [];

  constructor(
    /** `Date.now` in the API; the tests pass a clock they move. */
    private readonly now: () => number,
    private readonly quota: GenerationQuota = GENERATION_QUOTA,
  ) {}

  /** A refusal takes nothing: the trainer holds no lock and has nothing to release. */
  tryAcquire(trainerId: string): GenerationAccess {
    if (this.running.has(trainerId)) return GENERATION_IN_PROGRESS;
    this.forgetOutsideWindow();
    const trainerCount = this.recentByTrainer.get(trainerId)?.length ?? 0;
    // The API counts the generations still running too: trainers starting at once cannot all pass.
    const apiCount = this.recentForApi.length + this.running.size;
    if (trainerCount >= this.quota.perTrainer || apiCount >= this.quota.total) {
      // A09: the id only.
      this.logger.warn(`Generation quota reached for trainer ${trainerId}`);
      return GENERATION_QUOTA_REACHED;
    }
    this.running.add(trainerId);
    return 'GRANTED';
  }

  /**
   * Counts a generation that may have called the LLM, whether it succeeded or not: only a refusal
   * known to come before the LLM is never counted (ADR-0014, revision of 2026-12-14).
   */
  recordGeneration(trainerId: string): void {
    const at = this.now();
    this.recentForApi.push(at);
    const times = this.recentByTrainer.get(trainerId) ?? [];
    times.push(at);
    this.recentByTrainer.set(trainerId, times);
  }

  release(trainerId: string): void {
    this.running.delete(trainerId);
  }

  /** Memory stays bounded by the two ceilings: what left the window is dropped. */
  private forgetOutsideWindow(): void {
    const since = this.now() - this.quota.windowMs;
    this.recentForApi = this.recentForApi.filter((at) => at > since);
    for (const [trainerId, times] of this.recentByTrainer) {
      const kept = times.filter((at) => at > since);
      if (kept.length === 0) this.recentByTrainer.delete(trainerId);
      else this.recentByTrainer.set(trainerId, kept);
    }
  }
}
