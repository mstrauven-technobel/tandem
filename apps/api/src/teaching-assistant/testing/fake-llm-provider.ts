// Fake of the LlmProvider port, for the use cases (n° 13 onwards): gives back, call after call, the
// answers it was given, checked with the schema as the adapter does. An answer that is an
// LlmProviderError is thrown instead, to test a refusal or a provider down.
import {
  LlmProviderError,
  type LlmProvider,
  type StructuredOutputRequest,
} from '../application/llm-provider.js';

export class FakeLlmProvider implements LlmProvider {
  /** Every request received, to check what the use case sends (instructions, framed excerpts…). */
  readonly requests: StructuredOutputRequest<unknown>[] = [];

  private readonly answers: unknown[];

  /** One answer per call, in order: a correction loop gets the first, then the second… */
  constructor(...answers: unknown[]) {
    this.answers = answers;
  }

  generateObject<T>(request: StructuredOutputRequest<T>): Promise<T> {
    this.requests.push(request);
    if (this.answers.length === 0) {
      return Promise.reject(new Error('FakeLlmProvider: no answer left for this call'));
    }
    const answer = this.answers.shift();
    if (answer instanceof LlmProviderError) {
      return Promise.reject(answer);
    }
    const result = request.schema.safeParse(structuredClone(answer));
    return result.success
      ? Promise.resolve(result.data)
      : Promise.reject(new LlmProviderError('INVALID_OUTPUT', { cause: result.error }));
  }
}
