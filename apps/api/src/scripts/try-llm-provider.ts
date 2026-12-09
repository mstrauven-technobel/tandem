// One real call to the Anthropic API, launched by hand (`npm run llm:try -w apps/api`): never by
// the tests, which stay without network nor cost. It checks the key, the model and that structured
// outputs accept a discriminated union, as in the lesson plan (n° 12 of the roadmap). A few cents.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { AppConfigSchema } from '../config/app-config.js';
import { AnthropicLlmProvider } from '../teaching-assistant/infrastructure/anthropic-llm-provider.js';

const config = AppConfigSchema.pick({
  ANTHROPIC_API_KEY: true,
  LLM_MODEL: true,
  LLM_EFFORT: true,
}).parse(process.env);

// Same shape as LessonBlockSchema: a union on `kind`, which Zod writes as `oneOf`.
const ActivitySchema = z.strictObject({
  title: z.string().min(1),
  steps: z.array(
    z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('THEORY'), notion: z.string().min(1) }),
      z.strictObject({ kind: z.literal('PRACTICE'), durationMinutes: z.int().min(5).max(60) }),
    ]),
  ),
});

const provider = new AnthropicLlmProvider(new Anthropic({ apiKey: config.ANTHROPIC_API_KEY }), {
  model: config.LLM_MODEL,
  effort: config.LLM_EFFORT,
});

const activity = await provider.generateObject({
  instructions: 'Tu proposes de courtes activités de formation, en français.',
  input: 'Une activité sur la boucle while : une étape de théorie, puis une de pratique.',
  schema: ActivitySchema,
  maxTokens: 2000,
});

console.log(`Model: ${config.LLM_MODEL}, effort: ${config.LLM_EFFORT}`);
console.log(JSON.stringify(activity, null, 2));
