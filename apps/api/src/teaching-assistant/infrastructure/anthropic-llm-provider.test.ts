// The real SDK, with its HTTP replaced by a function that answers like the API: no network, no
// cost (testing.md), but the request we build and the answer we read go through the SDK for real.
import Anthropic from '@anthropic-ai/sdk';
import { Logger } from '@nestjs/common';
import { LessonPlanProposalSchema, teachingMethodProposalSchemaFor } from '@tandem/schemas';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { describeLlmProviderContract } from '../testing/llm-provider.contract.js';
import {
  AnthropicLlmProvider,
  createAnthropicLlmProvider,
  estimateCostUsd,
  LLM_CALL_TIMEOUT_MS,
  toOutputFormat,
} from './anthropic-llm-provider.js';

interface FakeApi {
  provider: AnthropicLlmProvider;
  /** The JSON bodies the SDK sent. */
  requests: Record<string, unknown>[];
}

/** A provider whose API answers `status` with this body, whatever the request. */
function fakeApi(status: number, body: unknown): FakeApi {
  const requests: Record<string, unknown>[] = [];
  const fetch = (_url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    requests.push(JSON.parse(init?.body as string) as Record<string, unknown>);
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    );
  };
  // maxRetries 0: an error of the fake API is final, the test does not wait for retries.
  const client = new Anthropic({ apiKey: 'test-only-key', fetch, maxRetries: 0 });
  return {
    provider: new AnthropicLlmProvider(client, { model: 'claude-haiku-5-5', effort: 'low' }),
    requests,
  };
}

/** A message of the Messages API, with one text block. */
function message(text: string, stopReason = 'end_turn', stopDetails: unknown = null) {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [{ type: 'text', text, citations: null }],
    stop_reason: stopReason,
    stop_sequence: null,
    stop_details: stopDetails,
    usage: { input_tokens: 10, output_tokens: 10 },
  };
}

const request = {
  instructions: 'Answer with a number.',
  input: 'Give me one.',
  schema: z.strictObject({ value: z.int().min(1) }),
  maxTokens: 128,
};

describe('AnthropicLlmProvider', () => {
  describeLlmProviderContract((answer) => fakeApi(200, message(JSON.stringify(answer))).provider);

  it('sends the model, the effort, the token ceiling and the schema of the configuration', async () => {
    const api = fakeApi(200, message('{"value":3}'));

    await api.provider.generateObject(request);

    expect(api.requests).toEqual([
      expect.objectContaining({
        model: 'claude-haiku-5-5',
        max_tokens: 128,
        system: 'Answer with a number.',
        messages: [{ role: 'user', content: 'Give me one.' }],
        output_config: {
          effort: 'low',
          format: {
            type: 'json_schema',
            schema: expect.objectContaining({ type: 'object' }) as unknown,
          },
        },
      }),
    ]);
    // Never disabled: the allowed models refuse it (ADR-0001).
    expect(api.requests[0]).not.toHaveProperty('thinking');
  });

  it('logs the tokens and the estimated cost of each call, refused or cut ones included', async () => {
    const logged = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      await fakeApi(200, message('{"val', 'max_tokens'))
        .provider.generateObject(request)
        .catch(() => undefined);

      expect(logged).toHaveBeenCalledWith(
        'claude-haiku-5-5 (low, max_tokens): tokens in=10 out=10, estimated cost=$0.0000',
      );
      // Numbers only: never the prompt (llm.md).
      expect(JSON.stringify(logged.mock.calls)).not.toContain(request.input);
    } finally {
      logged.mockRestore();
    }
  });

  it('estimates the cost from the price of the model, per million tokens', () => {
    expect(estimateCostUsd('claude-opus-5-5', 1_000_000, 1_000_000)).toBe(24);
    expect(estimateCostUsd('claude-sonnet-5-5', 20_000, 4_000)).toBeCloseTo(0.08);
    expect(estimateCostUsd('claude-haiku-5-5', 1_000_000, 0)).toBeCloseTo(0.1);
  });

  it('still checks the bounds the API cannot enforce (minimum, lengths)', async () => {
    await expect(
      fakeApi(200, message('{"value":0}')).provider.generateObject(request),
    ).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
  });

  it('rejects with INVALID_OUTPUT a text that is not JSON', async () => {
    await expect(
      fakeApi(200, message('Voici votre nombre : 3')).provider.generateObject(request),
    ).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
  });

  it('rejects with REFUSED a refusal of the model, before reading its text', async () => {
    const refusal = message('', 'refusal', { type: 'refusal', category: null, explanation: null });

    await expect(fakeApi(200, refusal).provider.generateObject(request)).rejects.toMatchObject({
      code: 'REFUSED',
    });
  });

  it('rejects with TRUNCATED an answer cut by the token ceiling', async () => {
    await expect(
      fakeApi(200, message('{"val', 'max_tokens')).provider.generateObject(request),
    ).rejects.toMatchObject({ code: 'TRUNCATED' });
  });

  it.each([401, 429, 529])('rejects with UNAVAILABLE an HTTP %i of the API', async (status) => {
    const error = { type: 'error', error: { type: 'api_error', message: 'Test error' } };

    await expect(fakeApi(status, error).provider.generateObject(request)).rejects.toMatchObject({
      code: 'UNAVAILABLE',
    });
  });

  it('gives up a call that never answers after one retry, with UNAVAILABLE', async () => {
    // The provider of the API, through its own factory; only the network is replaced (testing.md),
    // by a request that never answers until the SDK cancels it, and the clock by a fake one.
    let attempts = 0;
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string | URL | Request, init?: RequestInit) => {
      attempts += 1;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The request was aborted', 'AbortError'));
        });
      });
    });
    try {
      const provider = createAnthropicLlmProvider('test-only-key', {
        model: 'claude-haiku-5-5',
        effort: 'low',
      });
      const outcome = provider.generateObject(request).catch((error: unknown) => error);

      // The first call is cancelled at the timeout, the retry starts within the SDK's backoff.
      await vi.advanceTimersByTimeAsync(LLM_CALL_TIMEOUT_MS + 10_000);
      expect(attempts).toBe(2);
      await vi.advanceTimersByTimeAsync(LLM_CALL_TIMEOUT_MS);

      await expect(outcome).resolves.toMatchObject({ code: 'UNAVAILABLE' });
      expect(attempts).toBe(2);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('turns the discriminated unions of the lesson plan into anyOf, the form the API accepts', () => {
    // n° 12 of the roadmap: Zod writes a discriminated union as `oneOf`, which structured outputs
    // do not list; the SDK rewrites it as `anyOf`, and Zod keeps the variants exclusive.
    const sent = JSON.stringify(toOutputFormat(LessonPlanProposalSchema).schema);

    expect(sent).not.toContain('"oneOf"');
    expect(sent).toContain('"anyOf"');
  });

  it('sends the two shapes of an exercise as anyOf, the level as an enum and the bonus as a const', () => {
    // n° 25: a level OR a bonus, never both; checked here on the schema sent, not on the real API.
    const sent = JSON.stringify(toOutputFormat(teachingMethodProposalSchemaFor(true)).schema);

    expect(sent).toContain('"anyOf"');
    expect(sent).toContain('"enum":[0,1,2,3]');
    expect(sent).toContain('"const":true');
    expect(sent).not.toContain('solutionStatus');
  });
});
