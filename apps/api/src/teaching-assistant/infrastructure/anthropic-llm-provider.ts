// Adapter of the LlmProvider port on the official Anthropic SDK (ADR-0001): the only file of the
// API that imports it. Nothing of the SDK leaves this file, errors included.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';
import {
  LlmProviderError,
  type LlmProvider,
  type StructuredOutputRequest,
} from '../application/llm-provider.js';

/** The models ADR-0001 allows (Opus 5.5 at most); the choice among them comes with its own ADR. */
export const LLM_MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'] as const;
export type LlmModel = (typeof LLM_MODELS)[number];

export const LLM_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type LlmEffort = (typeof LLM_EFFORTS)[number];

export interface AnthropicSettings {
  model: LlmModel;
  /** Always sent: the default of the API changes from one model to another (ADR-0001). */
  effort: LlmEffort;
}

/** The way in for the module and the scripts: they give a key, never an SDK client (ADR-0001). */
export function createAnthropicLlmProvider(
  apiKey: string,
  settings: AnthropicSettings,
): AnthropicLlmProvider {
  return new AnthropicLlmProvider(new Anthropic({ apiKey }), settings);
}

export class AnthropicLlmProvider implements LlmProvider {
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
