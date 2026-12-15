import { describe, expect, it } from 'vitest';
import {
  chunkPage,
  MAX_LINE_CHARACTERS,
  chunkReferenceDocument,
  REFERENCE_CHUNK_TOKEN_BUDGET,
} from './chunk-reference-document.js';
import { MAX_TOKENS } from './local-embedder.js';

/** One word, one token: enough to test the budget without the model. */
const countWords = (text: string): number => text.split(/\s+/).filter((word) => word !== '').length;
const byWords = (budget: number) => ({ countTokens: countWords, budget });

describe('REFERENCE_CHUNK_TOKEN_BUDGET', () => {
  it('leaves room under what the model reads', () => {
    expect(REFERENCE_CHUNK_TOKEN_BUDGET).toBe(256);
    expect(REFERENCE_CHUNK_TOKEN_BUDGET).toBeLessThan(MAX_TOKENS);
  });
});

describe('chunkPage', () => {
  it('gives no chunk for an empty or blank page', () => {
    expect(chunkPage('', byWords(4))).toEqual([]);
    expect(chunkPage(' \n\n \n', byWords(4))).toEqual([]);
  });

  it('keeps a short page in one chunk', () => {
    expect(chunkPage('Les boucles\nen JavaScript', byWords(10))).toEqual([
      'Les boucles\nen JavaScript',
    ]);
  });

  it('groups paragraphs under the budget and repeats the last one in the next chunk', () => {
    expect(chunkPage('a b\n\nc d\n\ne f', byWords(4))).toEqual(['a b\n\nc d', 'c d\n\ne f']);
  });

  it('groups lines when the page has no blank line, as PDF.js gives most pages', () => {
    expect(chunkPage('a b\nc d\ne f', byWords(4))).toEqual(['a b\nc d', 'c d\ne f']);
  });

  it('drops the repeated paragraph when it leaves no room for the next one', () => {
    expect(chunkPage('a b c\n\nd e f', byWords(4))).toEqual(['a b c', 'd e f']);
  });

  it('cuts a paragraph over the budget between two sentences', () => {
    expect(chunkPage('Un deux. Trois quatre. Cinq six.', byWords(4))).toEqual([
      'Un deux. Trois quatre.',
      'Cinq six.',
    ]);
  });

  it('cuts a sentence over the budget between two words', () => {
    expect(chunkPage('un deux trois quatre cinq six', byWords(4))).toEqual([
      'un deux trois quatre',
      'cinq six',
    ]);
  });

  it('cuts a word over the budget in pieces, without losing a character', () => {
    const byCharacters = { countTokens: (text: string) => text.length, budget: 4 };

    const chunks = chunkPage('abcdefghij', byCharacters);

    expect(chunks.every((chunk) => chunk.length <= 4)).toBe(true);
    expect(chunks.join('')).toBe('abcdefghij');
  });

  it('never cuts an emoji in two', () => {
    const byCharacters = { countTokens: (text: string) => Array.from(text).length, budget: 2 };
    const text = String.fromCodePoint(0x1f600, 0x1f601, 0x1f602);

    const chunks = chunkPage(text, byCharacters);

    expect(chunks.join('')).toBe(text);
    expect(chunks.every((chunk) => chunk.isWellFormed())).toBe(true);
  });

  it('fails clearly, instead of recursing forever, when not one character fits', () => {
    // The title alone fills the budget: even one character is too much.
    const titleTooLong = { countTokens: (text: string) => 10 + text.length, budget: 5 };

    expect(() => chunkPage('ab', titleTooLong)).toThrow(/no room for a single character/);
  });

  it('never goes over the budget and never loses a word, on a long page', () => {
    const lines = Array.from(
      { length: 40 },
      (_, line) =>
        Array.from({ length: (line % 7) + 1 }, (_, word) => `w${line}_${word}`).join(' ') + '.',
    );

    const chunks = chunkPage(lines.join('\n'), byWords(10));

    expect(chunks.every((chunk) => countWords(chunk) <= 10)).toBe(true);
    const chunked = new Set(chunks.flatMap((chunk) => chunk.split(/\s+/)));
    expect(lines.flatMap((line) => line.split(' ')).filter((word) => !chunked.has(word))).toEqual(
      [],
    );
  });

  it('counts the tokens of each piece, not of the chunk grown so far', () => {
    // 300 lines of 5 words: counting the growing chunk would tokenize each line many times.
    const page = Array.from({ length: 300 }, (_, line) => `l${line} a b c d.`).join('\n');
    let counted = 0;
    const countingWords = (text: string): number => {
      counted += text.length;
      return countWords(text);
    };

    chunkPage(page, { countTokens: countingWords, budget: 100 });

    expect(counted).toBeLessThan(3 * page.length);
  });

  it('fills the budget without going over it, with a title in front and separators that cost', () => {
    // Like the model: a title of 3 tokens in front of every chunk, and 1 token per gap between
    // two words (a line break included).
    const titled = (text: string): number => {
      const words = countWords(text);
      return 3 + words + Math.max(words - 1, 0);
    };
    // 3 words and 2 gaps: 5 tokens per line, 1 more between two lines.
    const page = Array.from({ length: 9 }, (_, line) => `l${line} a b`).join('\n');

    const chunks = chunkPage(page, { countTokens: titled, budget: 20 });

    // 3 + 5 + 1 + 5 + 1 + 5 = 20: three lines, the last one repeated in the next chunk.
    expect(chunks.slice(0, 2)).toEqual(['l0 a b\nl1 a b\nl2 a b', 'l2 a b\nl3 a b\nl4 a b']);
    expect(chunks.every((chunk) => titled(chunk) <= 20)).toBe(true);
  });

  it('cuts a line over the maximum length before counting it, without losing a character', () => {
    const counted: number[] = [];
    const countingCharacters = (text: string): number => {
      counted.push(text.length);
      return text.length;
    };
    // Two maximum lengths: cut in two before any count, then in halves to fit the budget.
    const line = 'x'.repeat(MAX_LINE_CHARACTERS * 2);

    const chunks = chunkPage(line, { countTokens: countingCharacters, budget: 500 });

    expect(Math.max(...counted)).toBeLessThanOrEqual(MAX_LINE_CHARACTERS);
    expect(chunks.join('')).toBe(line);
  });

  it('fails clearly when the chunks would be over what the model reads', () => {
    // A counter that does not add up: the separator, measured on two one-word lines, is free, but
    // two longer lines joined cost far more. The count of the whole chunk, at the end, sees it.
    const broken = (text: string): number =>
      countWords(text) + (text.includes('\n') && countWords(text) > 2 ? 600 : 0);

    expect(() => chunkPage('a b\nc d', { countTokens: broken, budget: 100 })).toThrow(
      /over what the model reads/,
    );
  });
});

describe('chunkReferenceDocument', () => {
  it('numbers the chunks from 0 within each page, and skips the empty pages', () => {
    const pages = [
      { page: 1, text: 'a b\n\nc d\n\ne f' },
      { page: 2, text: '' },
      { page: 3, text: 'g' },
    ];

    expect(chunkReferenceDocument(pages, byWords(4))).toEqual([
      { page: 1, index: 0, text: 'a b\n\nc d' },
      { page: 1, index: 1, text: 'c d\n\ne f' },
      { page: 3, index: 0, text: 'g' },
    ]);
  });
});
