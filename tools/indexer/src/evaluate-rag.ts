// `npm run eval -w tools/indexer`: asks every question of data/rag-evaluation.json to the real
// index and prints the rank of the expected section, then hit@1/3/5 and MRR. Read only: needs
// ChromaDB (docker compose up -d), the downloaded model and the indexed materials
// (npm run index -w tools/indexer). No LLM, no cost.
import { createLocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore } from '@tandem/vector-store';
import {
  COURSE_MATERIALS_DIR,
  loadCourseMaterials,
  loadRagEvaluationSet,
  RAG_EVALUATION_FILE,
} from './load-data.js';
import { HIT_RANKS, rankOf, scoreRanks, SEARCH_LIMIT, toSearches } from './rag-evaluation.js';

// Every case checked against data/ before the model is loaded.
const searches = toSearches(
  loadRagEvaluationSet(RAG_EVALUATION_FILE),
  loadCourseMaterials(COURSE_MATERIALS_DIR),
);
const vectorStore = await createChromaVectorStore({ embedder: await createLocalEmbedder() });

const ranks: (number | null)[] = [];
for (const { evaluationCase, trainingCode } of searches) {
  const results = await vectorStore.searchSections(
    evaluationCase.question,
    { trainingCode },
    SEARCH_LIMIT,
  );
  const rank = rankOf(results, evaluationCase);
  ranks.push(rank);
  // What came first when the expected section did not: the clue to improve the set or the chunks.
  const first = results[0];
  const found = rank === null ? `not in the first ${SEARCH_LIMIT}` : `rank ${rank}`;
  const instead = rank === 1 || !first ? '' : ` (first: ${first.materialId}/${first.sectionId})`;
  console.log(`${found.padEnd(17)} ${evaluationCase.expectedSection}${instead}`);
}

const score = scoreRanks(ranks);
const percent = (share: number): string => `${Math.round(share * 100)} %`;
console.log(`\n${score.caseCount} questions`);
for (const k of HIT_RANKS) console.log(`hit@${k}: ${percent(score.hitRate[k])}`);
console.log(`MRR@${SEARCH_LIMIT}: ${score.meanReciprocalRank.toFixed(2)}`);
