// Cuts the text of an imported document into chunks to index (ADR-0005): page by page, so that a
// chunk always cites one page; within a page, paragraphs grouped under a token budget, the last
// paragraph repeated at the start of the next chunk. Never truncated: a text that does not fit is
// cut into smaller pieces, never shortened.
import { MAX_TOKENS } from './local-embedder.js';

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
 * A line longer than this is cut, by code points, before any count: the tokenizer of the model
 * overflows the call stack on a line of about 300 000 characters (measured, ADR-0005, second
 * revision of 2026-12-07). Far over one chunk, so a cut here never makes a chunk smaller.
 */
export const MAX_LINE_CHARACTERS = 10_000;

/** The line in pieces of at most `MAX_LINE_CHARACTERS` code points; an emoji is never cut. */
function cutLongLine(line: string): string[] {
  if (line.length <= MAX_LINE_CHARACTERS) return [line];
  const characters = Array.from(line);
  const pieces: string[] = [];
  for (let start = 0; start < characters.length; start += MAX_LINE_CHARACTERS) {
    pieces.push(characters.slice(start, start + MAX_LINE_CHARACTERS).join(''));
  }
  return pieces;
}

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

/** A piece of text and the tokens it adds to a chunk, counted once. */
interface Piece {
  text: string;
  cost: number;
}

/**
 * Tokens counted piece by piece, never on the text grown so far: each piece is tokenized once.
 *
 * Why adding up is safe: the tokenizer of the model turns every run of blanks into one space, then
 * cuts on spaces, so two pieces joined by a blank never merge into a new token. The tokens of
 * joined pieces are those of each piece, plus a constant per separator. With the model, that
 * constant is 1: it makes up for the "▁" left at the end of the title in `countTokens('')`, which
 * the first word of a piece absorbs. Measured on the real tokenizer: the sum is never under the
 * real count (apps/api, import-reference-document.pdf.test.ts). And every chunk is counted again
 * whole at the end (`chunkPage`), in case another tokenizer ever breaks this.
 */
interface TokenBudget {
  piece(text: string): Piece;
  /** Tokens a separator adds between two pieces, measured once per separator. */
  separatorCost(separator: string): number;
  /** Tokens left for the text, once the title and the prefix of every chunk are counted. */
  tokensLeft: number;
}

function tokenBudgetOf({ countTokens, budget }: ChunkingOptions): TokenBudget {
  const overhead = countTokens('');
  const cost = (text: string): number => countTokens(text) - overhead;
  const separatorCosts = new Map<string, number>();
  return {
    piece: (text) => ({ text, cost: cost(text) }),
    separatorCost: (separator) => {
      let measured = separatorCosts.get(separator);
      if (measured === undefined) {
        measured = cost(`x${separator}x`) - 2 * cost('x');
        separatorCosts.set(separator, measured);
      }
      return measured;
    },
    tokensLeft: budget - overhead,
  };
}

/**
 * Cuts a piece that does not fit: between sentences, then between words, then in halves for a
 * "word" longer than the budget (a long URL, a hash). The pieces are grouped back as long as they
 * fit, so a long paragraph gives few chunks, not one per sentence.
 */
function splitToFit(piece: Piece, budget: TokenBudget): Piece[] {
  if (piece.cost <= budget.tokensLeft) return [piece];
  for (const boundary of [SENTENCE_END, SPACES]) {
    const parts = piece.text.split(boundary).filter((part) => part !== '');
    if (parts.length > 1)
      return pack(
        parts.flatMap((part) => splitToFit(budget.piece(part), budget)),
        ' ',
        budget,
      );
  }
  // By code points, not UTF-16 units: an emoji is never cut in two.
  const characters = Array.from(piece.text);
  // One character that does not fit: only possible if the title alone fills the budget. An error
  // rather than an endless recursion.
  if (characters.length <= 1) {
    throw new Error('The chunk budget leaves no room for a single character');
  }
  const middle = Math.ceil(characters.length / 2);
  return [
    ...splitToFit(budget.piece(characters.slice(0, middle).join('')), budget),
    ...splitToFit(budget.piece(characters.slice(middle).join('')), budget),
  ];
}

/** Groups pieces that each fit, in order, as long as the group fits. */
function pack(pieces: readonly Piece[], separator: string, budget: TokenBudget): Piece[] {
  const separatorCost = budget.separatorCost(separator);
  const groups: Piece[] = [];
  let current: Piece | undefined;
  for (const piece of pieces) {
    const joinedCost = current ? current.cost + separatorCost + piece.cost : piece.cost;
    if (current && joinedCost <= budget.tokensLeft) {
      current = { text: `${current.text}${separator}${piece.text}`, cost: joinedCost };
    } else {
      if (current) groups.push(current);
      current = piece;
    }
  }
  if (current) groups.push(current);
  return groups;
}

/** The chunks of one page, in order. An empty page gives none. */
export function chunkPage(text: string, options: ChunkingOptions): string[] {
  const budget = tokenBudgetOf(options);
  const { units: pageUnits, separator } = units(text);
  const separatorCost = budget.separatorCost(separator);
  const pieces = pageUnits
    .flatMap(cutLongLine)
    .flatMap((unit) => splitToFit(budget.piece(unit), budget));

  const chunks: string[] = [];
  const close = (group: readonly Piece[]): void => {
    const chunk = group.map((piece) => piece.text).join(separator);
    // The sum of the pieces is checked against the model itself, once per chunk: never a chunk
    // the model would silently cut.
    if (options.countTokens(chunk) > MAX_TOKENS) {
      throw new Error('A chunk is over what the model reads: the token count does not add up');
    }
    chunks.push(chunk);
  };

  let current: Piece[] = [];
  let currentCost = 0;
  for (const piece of pieces) {
    const joinedCost = current.length > 0 ? currentCost + separatorCost + piece.cost : piece.cost;
    if (current.length > 0 && joinedCost > budget.tokensLeft) {
      close(current);
      // The last piece starts the next chunk too, so that an idea cut between two chunks is found
      // whole in one of them. Dropped when it would not leave room for the new piece.
      const last = current.at(-1);
      const withLast = last ? last.cost + separatorCost + piece.cost : Infinity;
      if (last && withLast <= budget.tokensLeft) {
        current = [last, piece];
        currentCost = withLast;
      } else {
        current = [piece];
        currentCost = piece.cost;
      }
    } else {
      current.push(piece);
      currentCost = joinedCost;
    }
  }
  if (current.length > 0) close(current);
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
