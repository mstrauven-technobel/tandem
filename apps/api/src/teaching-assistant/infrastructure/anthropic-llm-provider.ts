// Adapter of the LlmProvider port on the official Anthropic SDK (ADR-0001): the only file of the
// API that imports it. Nothing of the SDK leaves this file, errors included.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { Logger } from '@nestjs/common';
import type { z } from 'zod';
import {
  LlmProviderError,
  type LlmProvider,
  type StructuredOutputRequest,
} from '../application/llm-provider.js';

/** The models ADR-0001 allows (Opus 5.5 at most); the choice among them comes with its own ADR. */
export const LLM_MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'] as const;
export type LlmModel = (typeof LLM_MODELS)[number];

/**
 * Anthropic list prices in dollars per million tokens (2026-11), for an estimate in the logs only:
 * the bill stays the reference. Thinking tokens are billed and counted as output. Haiku costs more
 * above 100K input tokens ($0.50 / $2.50), far beyond our prompts.
 */
const PRICES_PER_MILLION_TOKENS: Record<LlmModel, { input: number; output: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-opus-5-5': { input: 4, output: 20 },
};

/** Estimated cost of one call, in dollars. */
export function estimateCostUsd(
  model: LlmModel,
  inputTokens: number,
  outputTokens: number,
): number {
  const price = PRICES_PER_MILLION_TOKENS[model];
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}

export const LLM_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type LlmEffort = (typeof LLM_EFFORTS)[number];

export interface AnthropicSettings {
  model: LlmModel;
  /** Always sent: the default of the API changes from one model to another (ADR-0001). */
  effort: LlmEffort;
}

/**
 * Ceiling of one call (OWASP LLM10). The SDK waits 10 minutes by default, and the trainer's lock
 * is held meanwhile. 5 minutes leaves room for a `max_tokens` of 16 000 at the usual speed of the
 * models; a hypothesis to adjust once measured, like the quota (ADR-0014).
 */
export const LLM_CALL_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * The SDK retries an overloaded API, a lost connection and a timeout. One retry rather than its
 * default of two: a call that does not answer then lasts at most 2 × LLM_CALL_TIMEOUT_MS.
 */
const LLM_MAX_RETRIES = 1;

/** The way in for the module and the scripts: they give a key, never an SDK client (ADR-0001). */
export function createAnthropicLlmProvider(
  apiKey: string,
  settings: AnthropicSettings,
): AnthropicLlmProvider {
  const client = new Anthropic({
    apiKey,
    timeout: LLM_CALL_TIMEOUT_MS,
    maxRetries: LLM_MAX_RETRIES,
  });
  return new AnthropicLlmProvider(client, settings);
}

export class AnthropicLlmProvider implements LlmProvider {
  private readonly logger = new Logger(AnthropicLlmProvider.name);

  constructor(
    private readonly client: Anthropic,
    private readonly settings: AnthropicSettings,
  ) {}

  async generateObject<T>(request: StructuredOutputRequest<T>): Promise<T> {
    let message: Anthropic.Message;
    try {
      // `create`, not `parse`: `parse` reads the text before we can see a refusal or a cut answer,
      // and would report both as invalid JSON. The schema still constrains the output here.
      message = await this.client.messages.create({
        model: this.settings.model,
        max_tokens: request.maxTokens,
        system: request.instructions,
        messages: [{ role: 'user', content: request.input }],
        // No `thinking`: these models think adaptively and refuse it disabled (ADR-0001).
        output_config: {
          effort: this.settings.effort,
          format: toOutputFormat(request.schema),
        },
      });
    } catch (error) {
      // Network, quota, key, server: the SDK has already retried what could be (2 times).
      throw new LlmProviderError('UNAVAILABLE', { cause: error });
    }

    // Logged before the checks: a refused or truncated answer is billed too. Numbers only, never
    // the prompt (llm.md).
    const { input_tokens, output_tokens } = message.usage;
    const cost = estimateCostUsd(this.settings.model, input_tokens, output_tokens);
    this.logger.log(
      `${this.settings.model} (${this.settings.effort}, ${message.stop_reason ?? 'no stop reason'}): ` +
        `tokens in=${input_tokens} out=${output_tokens}, estimated cost=$${cost.toFixed(4)}`,
    );

    if (message.stop_reason === 'refusal') {
      throw new LlmProviderError('REFUSED', { cause: message.stop_details });
    }
    if (message.stop_reason === 'max_tokens') {
      throw new LlmProviderError('TRUNCATED');
    }
    return parseAnswer(message, request.schema);
  }
}

/**
 * The JSON Schema sent to the API. The SDK adapts what Zod produces to what structured outputs
 * accept: `oneOf` (discriminated unions) becomes `anyOf`, and the bounds it cannot send
 * (lengths, minimum…) move to the description. Zod checks them all afterwards.
 */
export function toOutputFormat(schema: z.ZodType): Anthropic.JSONOutputFormat {
  const { type, schema: jsonSchema } = zodOutputFormat(schema);
  return { type, schema: jsonSchema };
}

/** Our own check, whatever the API promised (OWASP LLM05): JSON, then the full Zod schema. */
function parseAnswer<T>(message: Anthropic.Message, schema: z.ZodType<T>): T {
  const text = message.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new LlmProviderError('INVALID_OUTPUT', { cause: error });
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new LlmProviderError('INVALID_OUTPUT', { cause: result.error });
  }
  return result.data;
}
