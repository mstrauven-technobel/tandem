// Behaviour every LlmProvider must have, run against the fake and against the Anthropic adapter
// (on a fake HTTP server answer, never the network: testing.md). The fake can only be trusted in
// the tests of the use cases because it passes the same checks as the adapter.
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { LlmProvider } from '../application/llm-provider.js';

const GreetingSchema = z.strictObject({
  greeting: z.string().min(1),
  kind: z.enum(['FORMAL', 'CASUAL']),
});

const request = {
  instructions: 'Answer with a greeting.',
  input: 'Say hello to the group.',
  schema: GreetingSchema,
  maxTokens: 256,
};

/** `withAnswer` builds a provider whose LLM answers this JSON value. */
export function describeLlmProviderContract(withAnswer: (answer: unknown) => LlmProvider): void {
  describe('LlmProvider contract', () => {
    it('returns the object of the LLM when it matches the schema', async () => {
      const answer = { greeting: 'Bonjour à tous', kind: 'FORMAL' };

      await expect(withAnswer(answer).generateObject(request)).resolves.toEqual(answer);
    });

    it('rejects with INVALID_OUTPUT an answer that does not match the schema', async () => {
      await expect(
        withAnswer({ greeting: '', kind: 'RUDE' }).generateObject(request),
      ).rejects.toMatchObject({ name: 'LlmProviderError', code: 'INVALID_OUTPUT' });
    });

    it('rejects with INVALID_OUTPUT a field the schema does not have (strict objects)', async () => {
      await expect(
        withAnswer({ greeting: 'Salut', kind: 'CASUAL', extra: 'x' }).generateObject(request),
      ).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
    });
  });
}
