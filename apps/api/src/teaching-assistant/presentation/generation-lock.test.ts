import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { QUOTA_WINDOW_MS } from '@tandem/schemas';
import { GenerationLock } from './generation-lock.js';

const quota = { perTrainer: 3, total: 5, windowMs: QUOTA_WINDOW_MS };

let time: number;
let lock: GenerationLock;
let warned: MockInstance;

/** One generation that reached the LLM, from the lock to its release. */
const generate = (trainerId: string): void => {
  expect(lock.tryAcquire(trainerId)).toBe('GRANTED');
  lock.recordGeneration(trainerId);
  lock.release(trainerId);
};

beforeEach(() => {
  warned = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  time = 0;
  lock = new GenerationLock(() => time, quota);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GenerationLock', () => {
  it('refuses a second generation of the same trainer while one runs', () => {
    expect(lock.tryAcquire('alice')).toBe('GRANTED');

    expect(lock.tryAcquire('alice')).toBe('GENERATION_IN_PROGRESS');
    expect(lock.tryAcquire('bob')).toBe('GRANTED');
  });

  it('refuses a trainer past their quota, and only them', () => {
    for (let i = 0; i < quota.perTrainer; i += 1) generate('alice');

    expect(lock.tryAcquire('alice')).toBe('GENERATION_QUOTA_REACHED');
    expect(lock.tryAcquire('bob')).toBe('GRANTED');
  });

  it('takes no lock on a refusal: the next one is refused for the quota again', () => {
    for (let i = 0; i < quota.perTrainer; i += 1) generate('alice');
    lock.tryAcquire('alice');

    expect(lock.tryAcquire('alice')).toBe('GENERATION_QUOTA_REACHED');
  });

  it('grants again once the oldest generation is an hour old', () => {
    generate('alice');
    time = 10_000;
    generate('alice');
    generate('alice');

    time = QUOTA_WINDOW_MS - 1;
    expect(lock.tryAcquire('alice')).toBe('GENERATION_QUOTA_REACHED');
    time = QUOTA_WINDOW_MS;
    expect(lock.tryAcquire('alice')).toBe('GRANTED');
  });

  it('counts only what is recorded: a refusal before the LLM costs nothing', () => {
    for (let i = 0; i < quota.perTrainer * 2; i += 1) {
      expect(lock.tryAcquire('alice')).toBe('GRANTED');
      lock.release('alice');
    }

    expect(lock.tryAcquire('alice')).toBe('GRANTED');
  });

  it('refuses every trainer once the API reached its total, whoever generated', () => {
    for (const trainerId of ['alice', 'alice', 'bob', 'bob', 'carol']) generate(trainerId);

    expect(lock.tryAcquire('dave')).toBe('GENERATION_QUOTA_REACHED');
  });

  it('counts the generations still running in the total of the API', () => {
    for (const trainerId of ['alice', 'alice', 'bob', 'bob']) generate(trainerId);
    expect(lock.tryAcquire('carol')).toBe('GRANTED');

    // Carol has not been counted yet, but her generation runs: the fifth place is taken.
    expect(lock.tryAcquire('dave')).toBe('GENERATION_QUOTA_REACHED');
  });

  it('logs the id of a trainer refused for the quota, nothing else', () => {
    for (let i = 0; i < quota.perTrainer; i += 1) generate('alice');

    lock.tryAcquire('alice');

    expect(warned).toHaveBeenCalledTimes(1);
    expect(warned).toHaveBeenCalledWith('Generation quota reached for trainer alice');
  });
});
