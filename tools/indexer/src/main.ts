// `npm run index -w tools/indexer`: stores and indexes every course material and teaching method
// card of data/. Needs the seeded database (trainings, competencies, methods), ChromaDB
// (docker compose up -d) and the downloaded model. Safe to run again: an unchanged material is only
// reindexed, and the cards are replaced as a whole.
import { join } from 'node:path';
import { createPrismaClient } from '@tandem/db';
import { createLocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore } from '@tandem/vector-store';
import { checkCourseMaterialTokens, indexCourseMaterial } from './index-course-material.js';
import { checkTeachingMethodTokens, indexTeachingMethods } from './index-teaching-methods.js';
import {
  COURSE_MATERIALS_DIR,
  loadCourseMaterials,
  loadTeachingMethods,
  TEACHING_METHODS_FILE,
} from './load-data.js';
import { courseMaterialWarnings, teachingMethodWarnings } from './suspicious-phrase-warnings.js';

// The same database as the other scripts, which run from packages/db (`file:./dev.db` there).
// A relative DATABASE_URL would be read from tools/indexer, not packages/db: give an absolute path.
const url =
  process.env.DATABASE_URL ??
  `file:${join(import.meta.dirname, '..', '..', '..', 'packages', 'db', 'dev.db')}`;

// Invisible characters removed, then Zod (load-data.ts); then the warnings, the tokens and the
// fingerprint, in the order of ADR-0005.
const materials = loadCourseMaterials(COURSE_MATERIALS_DIR);
const methods = loadTeachingMethods(TEACHING_METHODS_FILE);
for (const message of [
  ...materials.flatMap(courseMaterialWarnings),
  ...teachingMethodWarnings(methods),
]) {
  console.warn(`Warning: ${message}`);
}
const embedder = await createLocalEmbedder();
const countPassageTokens = (text: string): number => embedder.countPassageTokens(text);

// Every file, then every token count, before the first write: one text too long changes nothing.
for (const material of materials) checkCourseMaterialTokens(material, countPassageTokens);
checkTeachingMethodTokens(methods, countPassageTokens);

const vectorStore = await createChromaVectorStore({ embedder });
const prisma = createPrismaClient(url);
const deps = { prisma, vectorStore, countPassageTokens };
try {
  for (const material of materials) {
    const outcome = await indexCourseMaterial(material, deps);
    console.log(`${material.id} v${material.version}: ${outcome}`);
  }
  await indexTeachingMethods(methods, deps);
  console.log(`${methods.length} teaching methods indexed`);
} finally {
  await prisma.$disconnect();
}
