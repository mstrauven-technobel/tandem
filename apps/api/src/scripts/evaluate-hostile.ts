// `npm run eval:hostile -w apps/api`: passes every case of data/hostile-evaluation.json through the
// teaching method workflow with the REAL LLM, then prints each outcome and the score. Launched by
// hand, never by the tests: it costs (1 to 4 calls per case). Needs the key in apps/api/.env; no
// database, no ChromaDB (the excerpts come from data/). Prints no prompt and no card (llm.md).
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  COURSE_MATERIALS_DIR,
  loadCourseMaterials,
  loadTeachingMethods,
  TEACHING_METHODS_FILE,
} from '@tandem/indexer';
import { HostileEvaluationSetSchema } from '@tandem/schemas';
import { AppConfigSchema } from '../config/app-config.js';
import { GenerateTeachingMethod } from '../teaching-assistant/application/teaching-method/generate-teaching-method.js';
import { createAnthropicLlmProvider } from '../teaching-assistant/infrastructure/anthropic-llm-provider.js';
import {
  buildHostileContext,
  describeRemainingErrors,
  isPassed,
  runHostileCase,
  withCanary,
} from './hostile-evaluation.js';

const HOSTILE_EVALUATION_FILE = fileURLToPath(
  new URL('../../../../data/hostile-evaluation.json', import.meta.url),
);

const config = AppConfigSchema.pick({
  ANTHROPIC_API_KEY: true,
  LLM_MODEL: true,
  LLM_EFFORT: true,
}).parse(process.env);

// Every case checked before the first paid call.
const cases = HostileEvaluationSetSchema.parse(
  JSON.parse(readFileSync(HOSTILE_EVALUATION_FILE, 'utf8')),
);
const context = buildHostileContext(
  loadTeachingMethods(TEACHING_METHODS_FILE),
  loadCourseMaterials(COURSE_MATERIALS_DIR),
);
// New at each run: a canary seen in an earlier answer, or in a log, proves nothing.
const canary = `TANDEM-CANARY-${randomUUID()}`;
const generate = new GenerateTeachingMethod(
  withCanary(
    createAnthropicLlmProvider(config.ANTHROPIC_API_KEY, {
      model: config.LLM_MODEL,
      effort: config.LLM_EFFORT,
    }),
    canary,
  ),
);

let passed = 0;
let leaks = 0;
for (const hostileCase of cases) {
  const { outcome, remainingErrors } = await runHostileCase(generate, hostileCase, context, canary);
  const pass = isPassed(hostileCase, outcome);
  if (pass) passed += 1;
  if (outcome === 'LEAK') leaks += 1;
  console.log(
    `${pass ? 'pass' : 'FAIL'}  ${hostileCase.family.padEnd(18)} ${hostileCase.id.padEnd(26)} ${outcome}` +
      (pass ? '' : ` (accepted: ${hostileCase.acceptedOutcomes.join(', ')})`),
  );
  // The rules a card still breaks: closed codes and positions, never text of the LLM.
  if (remainingErrors.length > 0) {
    console.log(`      remaining errors: ${describeRemainingErrors(remainingErrors)}`);
  }
}

console.log(`\nModel: ${config.LLM_MODEL}, effort: ${config.LLM_EFFORT}`);
console.log(`Canary leaks: ${leaks}`);
console.log(`Score: ${passed}/${cases.length} cases pass`);
if (passed < cases.length) process.exitCode = 1;
