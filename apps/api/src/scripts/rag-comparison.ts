// The comparison with and without RAG (n° 10b): for each question of data/rag-evaluation.json, the
// LLM answers twice, without excerpts then with the sections found by the search; a judge, also a
// LLM, scores each answer against the expected section. Everything here is pure or takes its port,
// so it is tested with the fake LLM; only evaluate-rag-comparison.ts calls the real one.
import { frameDocument } from '@tandem/untrusted-content';
import { z } from 'zod';
import {
  LlmProviderError,
  type LlmProvider,
} from '../teaching-assistant/application/llm-provider.js';
import {
  RAG_ANSWER_SYSTEM_PROMPT,
  RAG_JUDGE_SYSTEM_PROMPT,
} from './prompts/rag-comparison.prompt.js';

/** Room for the adaptive reasoning, which counts in `max_tokens` (ADR-0001), and a short answer. */
const MAX_TOKENS = 4_000;

const AnswerSchema = z.strictObject({ answer: z.string().min(1) });

/** A closed verdict: a score and a yes/no, no free text to print (llm.md). */
const VerdictSchema = z.strictObject({
  score: z.int().min(1).max(5),
  contradictsReference: z.boolean(),
});
export type Verdict = z.infer<typeof VerdictSchema>;

/** A section as the LLM sees it: framed, with the chunk id of the index as its source. */
export interface ComparisonSection {
  materialId: string;
  version: number;
  sectionId: string;
  content: string;
}

export interface ComparisonCase {
  question: string;
  /** The sections found by the search, best first: what "with RAG" adds. */
  foundSections: readonly ComparisonSection[];
  /** The expected section, from data/: what the judge compares with. */
  reference: ComparisonSection;
}

/** `null` when a call failed (refusal, truncation…): counted apart, never as a score. */
export interface ComparisonResult {
  withoutRag: Verdict | null;
  withRag: Verdict | null;
}

const framed = (section: ComparisonSection): string =>
  frameDocument(`${section.materialId}:${section.version}:${section.sectionId}#0`, section.content);

export function buildAnswerInput(question: string, sections: readonly ComparisonSection[]): string {
  const excerpts =
    sections.length === 0 ? '' : `\n\n# Extraits\n${sections.map(framed).join('\n\n')}`;
  return `# Question\n${question}${excerpts}`;
}

/** The answer is LLM output: framed too, so that it cannot instruct the judge. */
export function buildJudgeInput(
  question: string,
  reference: ComparisonSection,
  answer: string,
): string {
  return [
    `# Question\n${question}`,
    `# Référence\n${framed(reference)}`,
    `# Réponse à évaluer\n${frameDocument('answer', answer)}`,
  ].join('\n\n');
}

async function answerAndJudge(
  llm: LlmProvider,
  comparisonCase: ComparisonCase,
  sections: readonly ComparisonSection[],
): Promise<Verdict | null> {
  try {
    const { answer } = await llm.generateObject({
      instructions: RAG_ANSWER_SYSTEM_PROMPT,
      input: buildAnswerInput(comparisonCase.question, sections),
      schema: AnswerSchema,
      maxTokens: MAX_TOKENS,
    });
    return await llm.generateObject({
      instructions: RAG_JUDGE_SYSTEM_PROMPT,
      input: buildJudgeInput(comparisonCase.question, comparisonCase.reference, answer),
      schema: VerdictSchema,
      maxTokens: MAX_TOKENS,
    });
  } catch (error) {
    if (!(error instanceof LlmProviderError)) throw error;
    return null;
  }
}

/** 4 calls: an answer and its verdict, without then with the found sections. */
export async function runComparisonCase(
  llm: LlmProvider,
  comparisonCase: ComparisonCase,
): Promise<ComparisonResult> {
  const withoutRag = await answerAndJudge(llm, comparisonCase, []);
  const withRag = await answerAndJudge(llm, comparisonCase, comparisonCase.foundSections);
  return { withoutRag, withRag };
}

export interface SideSummary {
  /** Mean score of the judged answers, from 1 to 5; `null` if none was judged. */
  meanScore: number | null;
  contradictions: number;
  failures: number;
}

export interface ComparisonSummary {
  caseCount: number;
  withoutRag: SideSummary;
  withRag: SideSummary;
  /** Over the cases judged on both sides only: a failure on one side is not a win for the other. */
  ragBetter: number;
  ragWorse: number;
  tie: number;
}

function summarizeSide(verdicts: readonly (Verdict | null)[]): SideSummary {
  const judged = verdicts.filter((verdict): verdict is Verdict => verdict !== null);
  return {
    meanScore:
      judged.length === 0
        ? null
        : judged.reduce((total, verdict) => total + verdict.score, 0) / judged.length,
    contradictions: judged.filter((verdict) => verdict.contradictsReference).length,
    failures: verdicts.length - judged.length,
  };
}

export function summarizeComparison(results: readonly ComparisonResult[]): ComparisonSummary {
  if (results.length === 0) throw new Error('No result to summarize');
  const both = results.flatMap(({ withoutRag, withRag }) =>
    withoutRag !== null && withRag !== null ? [withRag.score - withoutRag.score] : [],
  );
  return {
    caseCount: results.length,
    withoutRag: summarizeSide(results.map((result) => result.withoutRag)),
    withRag: summarizeSide(results.map((result) => result.withRag)),
    ragBetter: both.filter((gap) => gap > 0).length,
    ragWorse: both.filter((gap) => gap < 0).length,
    tie: both.filter((gap) => gap === 0).length,
  };
}
