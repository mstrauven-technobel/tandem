// Runs the real model, offline, from `models/` (`npm run models:download -w packages/embeddings`
// once). No network: a missing model fails the tests with that instruction.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createLocalEmbedder,
  EMBEDDING_BATCH_SIZE,
  MAX_TOKENS,
  type LocalEmbedder,
} from './local-embedder.js';
import { EMBEDDING_DIMENSION } from './model.js';

/** The vectors are normalized: their dot product is the cosine similarity. */
const similarity = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);

const norm = (vector: readonly number[]): number => Math.sqrt(similarity(vector, vector));

// Short excerpts in the style of the seed materials (data/course-materials).
const whileLoop =
  'La boucle while répète son bloc tant que la condition est vraie. Le bloc doit faire évoluer la condition, sinon la boucle ne s’arrête jamais.';
const nativeVlan =
  'Le VLAN natif circule sans étiquette sur le trunk 802.1Q : il doit être identique aux deux extrémités du lien.';

let embedder: LocalEmbedder;

beforeAll(async () => {
  embedder = await createLocalEmbedder();
}, 60_000);

describe('createLocalEmbedder', () => {
  it(`returns one normalized vector of ${EMBEDDING_DIMENSION} dimensions per passage`, async () => {
    const vectors = await embedder.embedPassages([whileLoop, nativeVlan]);

    expect(vectors).toHaveLength(2);
    for (const vector of vectors) {
      expect(vector).toHaveLength(EMBEDDING_DIMENSION);
      expect(norm(vector)).toBeCloseTo(1, 5);
    }
  });

  it('finds the related passage closer to a French question than an unrelated one', async () => {
    const [loopVector, vlanVector] = await embedder.embedPassages([whileLoop, nativeVlan]);
    const question = await embedder.embedQuery('Comment éviter une boucle infinie ?');

    expect(similarity(question, loopVector!)).toBeGreaterThan(similarity(question, vlanVector!));
  });

  it('matches the other way round for a network question', async () => {
    const [loopVector, vlanVector] = await embedder.embedPassages([whileLoop, nativeVlan]);
    const question = await embedder.embedQuery('Pourquoi mon trunk mélange-t-il deux VLAN ?');

    expect(similarity(question, vlanVector!)).toBeGreaterThan(similarity(question, loopVector!));
  });

  it('keeps the order of the passages across batches, with the vectors of single calls', async () => {
    // Two batches and a bit: the passages after the first batch must not shift.
    const passages = Array.from(
      { length: EMBEDDING_BATCH_SIZE * 2 + 1 },
      (_, index) => `${index % 2 === 0 ? whileLoop : nativeVlan} (${index})`,
    );

    const vectors = await embedder.embedPassages(passages);

    expect(vectors).toHaveLength(passages.length);
    for (const index of [0, EMBEDDING_BATCH_SIZE, passages.length - 1]) {
      const [alone] = await embedder.embedPassages([passages[index]!]);
      // Not exactly 1: in a batch, the shorter texts are padded and the 8-bit model rounds a bit
      // differently. A neighbour (the other excerpt) would be far lower.
      expect(similarity(vectors[index]!, alone!)).toBeGreaterThan(0.99);
    }
  });

  it('returns no vector for no passage', async () => {
    expect(await embedder.embedPassages([])).toEqual([]);
  });

  it('prefixes queries and passages differently, as e5 expects', async () => {
    const [asPassage] = await embedder.embedPassages([whileLoop]);
    const asQuery = await embedder.embedQuery(whileLoop);

    expect(asQuery).not.toEqual(asPassage);
  });

  it('counts the tokens of a passage, prefix and special tokens included', () => {
    const short = embedder.countPassageTokens('boucle');
    const long = embedder.countPassageTokens(whileLoop);

    // "passage: boucle" plus the start and end tokens: a handful, never zero.
    expect(short).toBeGreaterThan(3);
    expect(short).toBeLessThan(10);
    expect(long).toBeGreaterThan(short);
  });

  it('counts more than the model limit for a text that would be truncated', () => {
    expect(embedder.countPassageTokens('boucle '.repeat(600))).toBeGreaterThan(MAX_TOKENS);
  });

  it('refuses to start without the downloaded model, instead of downloading it', async () => {
    const emptyDir = mkdtempSync(join(tmpdir(), 'tandem-models-'));
    try {
      await expect(createLocalEmbedder(emptyDir)).rejects.toThrow(/npm run models:download/);
    } finally {
      rmSync(emptyDir, { recursive: true, force: true });
    }
  });
});
