// Cuts the text of an imported document into chunks to index (ADR-0005): page by page, so that a
// chunk always cites one page; within a page, paragraphs grouped under a token budget, the last
// paragraph repeated at the start of the next chunk. Never truncated: a text that does not fit is
// cut into smaller pieces, never shortened.
import { MAX_TOKENS } from '@tandem/embeddings';

/**
 * Tokens of a chunk, half of what the model reads (`MAX_TOKENS`): a passage precise enough to be
 * cited, and room left for the title the indexing adds in front of it. A setting, not a rule.
 */
export const REFERENCE_CHUNK_TOKEN_BUDGET = MAX_TOKENS / 2;

export interface ChunkingOptions {
  /** Tokens of a text as it will be embedded (`LocalEmbedder.countPassageTokens`, title included). */
  countTokens: (text: string) => number;
  budget: number;
}

export interface ReferenceChunk {
  /** Counted from 1. */
  page: number;
  /** Counted from 0 within the page: the chunk id is `{documentId}:p{page}#{index}`. */
  index: number;
  text: string;
}

const SENTENCE_END = /(?<=[.!?…])\s+/;
const SPACES = /\s+/;

/**
 * Paragraphs when the page has blank lines between blocks; lines otherwise. PDF.js marks the end
 * of each line, not the end of a paragraph, so most extracted pages only have lines.
 */
function units(text: string): { units: string[]; separator: string } {
  const byParagraph = /\n\s*\n/.test(text);
  const separator = byParagraph ? '\n\n' : '\n';
  const pieces = text.split(byParagraph ? /\n\s*\n/ : '\n');
  return { units: pieces.map((piece) => piece.trim()).filter((piece) => piece !== ''), separator };
}

/**
 * Cuts a text that does not fit: between sentences, then between words, then in halves for a
 * "word" longer than the budget (a long URL, a hash). The pieces are grouped back as long as they
 * fit, so a long paragraph gives few chunks, not one per sentence.
 */
function splitToFit(text: string, fits: (text: string) => boolean): string[] {
  if (fits(text)) return [text];
  for (const boundary of [SENTENCE_END, SPACES]) {
    const pieces = text.split(boundary).filter((piece) => piece !== '');
    if (pieces.length > 1)
      return pack(
        pieces.flatMap((piece) => splitToFit(piece, fits)),
        ' ',
        fits,
      );
  }
  // By code points, not UTF-16 units: an emoji is never cut in two.
  const characters = Array.from(text);
  // One character that does not fit: only possible if the title alone fills the budget. An error
  // rather than an endless recursion.
  if (characters.length <= 1) {
    throw new Error('The chunk budget leaves no room for a single character');
  }
  const middle = Math.ceil(characters.length / 2);
  return [
    ...splitToFit(characters.slice(0, middle).join(''), fits),
    ...splitToFit(characters.slice(middle).join(''), fits),
  ];
}

/** Groups pieces that each fit, in order, as long as the group fits. */
function pack(pieces: readonly string[], separator: string, fits: (text: string) => boolean) {
  const groups: string[] = [];
  let current = '';
  for (const piece of pieces) {
    const joined = current === '' ? piece : `${current}${separator}${piece}`;
    if (current !== '' && !fits(joined)) {
      groups.push(current);
      current = piece;
    } else {
      current = joined;
    }
  }
  if (current !== '') groups.push(current);
  return groups;
}

/** The chunks of one page, in order. An empty page gives none. */
export function chunkPage(text: string, { countTokens, budget }: ChunkingOptions): string[] {
  const fits = (candidate: string): boolean => countTokens(candidate) <= budget;
  const { units: pageUnits, separator } = units(text);
  const pieces = pageUnits.flatMap((unit) => splitToFit(unit, fits));

  const chunks: string[] = [];
  let current: string[] = [];
  for (const piece of pieces) {
    if (current.length > 0 && !fits([...current, piece].join(separator))) {
      chunks.push(current.join(separator));
      // The last piece starts the next chunk too, so that an idea cut between two chunks is found
      // whole in one of them. Dropped when it would not leave room for the new piece.
      const last = current.at(-1) ?? '';
      current = fits(`${last}${separator}${piece}`) ? [last, piece] : [piece];
    } else {
      current.push(piece);
    }
  }
  if (current.length > 0) chunks.push(current.join(separator));
  return chunks;
}

/** The chunks of every page, numbered for their ids. */
export function chunkReferenceDocument(
  pages: readonly { page: number; text: string }[],
  options: ChunkingOptions,
): ReferenceChunk[] {
  return pages.flatMap(({ page, text }) =>
    chunkPage(text, options).map((chunk, index) => ({ page, index, text: chunk })),
  );
}
