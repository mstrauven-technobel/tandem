// Measures the retrieval of the RAG on the hand-written evaluation set (data/rag-evaluation.json):
// for each question, the rank of the expected section among the results of the search. Pure: the
// script (evaluate-rag.ts) runs the searches, these functions check the set and compute the score.
import type { CourseMaterial, RagEvaluationCase, TrainingCode } from '@tandem/schemas';
import type { SectionSearchResult } from '@tandem/vector-store';

/** hit@1, hit@3, hit@5: the workflow will give the model 3 to 5 sections. */
export const HIT_RANKS = [1, 3, 5] as const;
export type HitRank = (typeof HIT_RANKS)[number];

/** Results asked of each search: the largest rank measured. */
export const SEARCH_LIMIT = Math.max(...HIT_RANKS);

export interface RagEvaluationScore {
  caseCount: number;
  /** Share of the questions whose expected section is in the first k results, from 0 to 1. */
  hitRate: Record<HitRank, number>;
  /** Mean of 1 / rank, 0 when the section is not in the first `SEARCH_LIMIT` results (MRR@5). */
  meanReciprocalRank: number;
}

/** A question of the set, with the training its search is filtered by. */
export interface RagEvaluationSearch {
  evaluationCase: RagEvaluationCase;
  trainingCode: TrainingCode;
}

/**
 * The training of each question, taken from its expected material: the search is filtered by
 * training, as in the application. A case that names an unknown material or section would only
 * score 0 without saying why: the whole set is refused, every mistake listed.
 */
export function toSearches(
  cases: readonly RagEvaluationCase[],
  materials: readonly CourseMaterial[],
): RagEvaluationSearch[] {
  const byId = new Map(materials.map((material) => [material.id, material]));
  const searches: RagEvaluationSearch[] = [];
  const mistakes: string[] = [];
  for (const evaluationCase of cases) {
    const { question, expectedMaterialId, expectedSection } = evaluationCase;
    const material = byId.get(expectedMaterialId);
    if (material?.sections.some(({ id }) => id === expectedSection)) {
      searches.push({ evaluationCase, trainingCode: material.trainingCode });
    } else {
      mistakes.push(`"${question}": no section ${expectedSection} in ${expectedMaterialId}`);
    }
  }
  if (mistakes.length > 0) {
    throw new Error(`The evaluation set names unknown sections:\n${mistakes.join('\n')}`);
  }
  return searches;
}

/** The rank (from 1) of the expected section in the results, best first; null if absent. */
export function rankOf(
  results: readonly Pick<SectionSearchResult, 'materialId' | 'sectionId'>[],
  { expectedMaterialId, expectedSection }: RagEvaluationCase,
): number | null {
  const index = results.findIndex(
    ({ materialId, sectionId }) =>
      materialId === expectedMaterialId && sectionId === expectedSection,
  );
  return index === -1 ? null : index + 1;
}

/** The score of the whole set, from the rank found for each question. */
export function scoreRanks(ranks: readonly (number | null)[]): RagEvaluationScore {
  if (ranks.length === 0) throw new Error('No rank to score');
  const share = (count: number): number => count / ranks.length;
  const hitRate = Object.fromEntries(
    HIT_RANKS.map((k) => [k, share(ranks.filter((rank) => rank !== null && rank <= k).length)]),
  ) as Record<HitRank, number>;
  const reciprocalRanks = ranks.map((rank) => (rank === null ? 0 : 1 / rank));
  return {
    caseCount: ranks.length,
    hitRate,
    meanReciprocalRank: share(reciprocalRanks.reduce((sum, value) => sum + value, 0)),
  };
}
