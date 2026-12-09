import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { describeLlmProviderContract } from '../application/llm-provider.contract.js';
import { LlmProviderError } from '../application/llm-provider.js';
import { FakeLlmProvider } from './fake-llm-provider.js';

const request = {
  instructions: 'Give a number.',
  input: 'One number, please.',
  schema: z.strictObject({ value: z.int() }),
  maxTokens: 64,
};

describe('FakeLlmProvider', () => {
  describeLlmProviderContract((answer) => new FakeLlmProvider(answer));

  it('gives its answers in order, one per call, and records each request', async () => {
    const fake = new FakeLlmProvider({ value: 1 }, { value: 2 });

    await expect(fake.generateObject(request)).resolves.toEqual({ value: 1 });
    await expect(fake.generateObject(request)).resolves.toEqual({ value: 2 });
    expect(fake.requests).toEqual([request, request]);
  });

  it('throws the provider error it was given', async () => {
    const fake = new FakeLlmProvider(new LlmProviderError('REFUSED'));

    await expect(fake.generateObject(request)).rejects.toMatchObject({ code: 'REFUSED' });
  });

  it('fails clearly when a test did not plan enough answers', async () => {
    await expect(new FakeLlmProvider().generateObject(request)).rejects.toThrow(/no answer left/);
  });
});
