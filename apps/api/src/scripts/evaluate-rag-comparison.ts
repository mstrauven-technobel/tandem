// `npm run eval:rag-llm -w apps/api`: asks every question of data/rag-evaluation.json to the REAL
// LLM, without then with the sections found by the real search, and has each answer scored by a
// judge against the expected section. Launched by hand, never by the tests: it costs (4 calls per
// question). Needs the key in apps/api/.env, ChromaDB, the downloaded model and the indexed
// materials. Prints scores only: no prompt, no answer (llm.md).
import { createLocalEmbedder } from '@tandem/embeddings';
import {
  COURSE_MATERIALS_DIR,
  loadCourseMaterials,
  loadRagEvaluationSet,
  RAG_EVALUATION_FILE,
  SEARCH_LIMIT,
  toSearches,
} from '@tandem/indexer';
import { createChromaVectorStore } from '@tandem/vector-store';
import { AppConfigSchema } from '../config/app-config.js';
import { createAnthropicLlmProvider } from '../teaching-assistant/infrastructure/anthropic-llm-provider.js';
import {
  runComparisonCase,
  summarizeComparison,
  type ComparisonResult,
  type SideSummary,
  type Verdict,
} from './rag-comparison.js';

const config = AppConfigSchema.pick({
  ANTHROPIC_API_KEY: true,
  LLM_MODEL: true,
  LLM_EFFORT: true,
}).parse(process.env);

// Every case checked against data/ before the model is loaded and the first paid call.
const materials = loadCourseMaterials(COURSE_MATERIALS_DIR);
const searches = toSearches(loadRagEvaluationSet(RAG_EVALUATION_FILE), materials);
const vectorStore = await createChromaVectorStore({ embedder: await createLocalEmbedder() });
const llm = createAnthropicLlmProvider(config.ANTHROPIC_API_KEY, {
  model: config.LLM_MODEL,
  effort: config.LLM_EFFORT,
});

const describeVerdict = (verdict: Verdict | null): string =>
  verdict === null
    ? 'failed'
    : `${verdict.score}/5${verdict.contradictsReference ? ' (contradicts)' : ''}`;

const results: ComparisonResult[] = [];
for (const { evaluationCase, trainingCode } of searches) {
  const material = materials.find(({ id }) => id === evaluationCase.expectedMaterialId)!;
  const section = material.sections.find(({ id }) => id === evaluationCase.expectedSection)!;
  const found = await vectorStore.searchSections(
    evaluationCase.question,
    { trainingCode },
    SEARCH_LIMIT,
  );
  const result = await runComparisonCase(llm, {
    question: evaluationCase.question,
    foundSections: found,
    reference: {
      materialId: material.id,
      version: material.version,
      sectionId: section.id,
      content: section.content,
    },
  });
  results.push(result);
  console.log(
    `without: ${describeVerdict(result.withoutRag).padEnd(18)} with: ${describeVerdict(result.withRag).padEnd(18)} ${evaluationCase.expectedSection}`,
  );
}

const summary = summarizeComparison(results);
const describeSide = ({ meanScore, contradictions, failures }: SideSummary): string =>
  `mean ${meanScore === null ? '-' : meanScore.toFixed(2)}/5, ${contradictions} contradiction(s), ${failures} failure(s)`;
console.log(`\nModel: ${config.LLM_MODEL}, effort: ${config.LLM_EFFORT}`);
console.log(`${summary.caseCount} questions`);
console.log(`Without RAG: ${describeSide(summary.withoutRag)}`);
console.log(`With RAG:    ${describeSide(summary.withRag)}`);
console.log(`RAG better: ${summary.ragBetter}, worse: ${summary.ragWorse}, tie: ${summary.tie}`);
