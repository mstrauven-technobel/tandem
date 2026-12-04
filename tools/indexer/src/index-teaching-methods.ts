// Indexes the teaching method cards: the whole catalogue at once, so a method removed from the
// file is removed from the index. Methods have no version: SQLite only keeps their code and name
// (seed), for the trainers' preferences.
import type { PrismaClient } from '@tandem/db';
import { MAX_TOKENS } from '@tandem/embeddings';
import type { TeachingMethod } from '@tandem/schemas';
import { teachingMethodText, type VectorStore } from '@tandem/vector-store';
import { checkNoInvisibleCharacters } from './check-cleaned.js';

export interface TeachingMethodIndexerDependencies {
  prisma: PrismaClient;
  vectorStore: VectorStore;
  /** `LocalEmbedder.countPassageTokens`; the tests pass a simpler counter. */
  countPassageTokens: (text: string) => number;
}

/** Refuses, never truncates (ADR-0004): the embedded text of every method. */
export function checkTeachingMethodTokens(
  methods: readonly TeachingMethod[],
  countPassageTokens: (text: string) => number,
): void {
  for (const method of methods) {
    const tokens = countPassageTokens(teachingMethodText(method));
    if (tokens > MAX_TOKENS) {
      throw new Error(
        `Teaching method ${method.code}: ${tokens} tokens, over the ${MAX_TOKENS} the model reads. Shorten its principle.`,
      );
    }
  }
}

/**
 * A method indexed but unknown to SQLite could be proposed, yet no trainer could ever set a
 * comfort level for it: every code must already be seeded.
 */
async function checkSeeded(
  methods: readonly TeachingMethod[],
  prisma: PrismaClient,
): Promise<void> {
  const codes = methods.map((method) => method.code);
  const known = await prisma.teachingMethod.findMany({
    where: { code: { in: codes } },
    select: { code: true },
  });
  const missing = codes.filter((code) => !known.some((method) => method.code === code));
  if (missing.length > 0) {
    throw new Error(
      `Teaching methods unknown to the database: ${missing.join(', ')} (seed it first: npm run seed -w packages/db)`,
    );
  }
}

export async function indexTeachingMethods(
  methods: readonly TeachingMethod[],
  { prisma, vectorStore, countPassageTokens }: TeachingMethodIndexerDependencies,
): Promise<void> {
  // Replacing with an empty list would wipe every method from the index: never a wanted result.
  if (methods.length === 0) throw new Error('The teaching method catalogue is empty');
  checkNoInvisibleCharacters(methods, 'Teaching method catalogue');
  checkTeachingMethodTokens(methods, countPassageTokens);
  await checkSeeded(methods, prisma);
  await vectorStore.replaceTeachingMethods(methods);
}
