import { describe, expect, it } from 'vitest';
import {
  checkChunkCount,
  checkCopyAllowed,
  checkHasText,
  checkPageCount,
  checkPdfFile,
  checkTextLength,
  DOCUMENT_LIMITS,
  type DocumentLimits,
  pagesWithoutText,
} from './document-extraction.js';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const limits: DocumentLimits = {
  maxBytes: 100,
  maxPages: 3,
  maxTextLength: 10,
  timeoutMs: 1000,
  maxHeapMb: 64,
  maxChunks: 2,
  indexingTimeoutMs: 1000,
};

describe('DOCUMENT_LIMITS', () => {
  it('follows ADR-0005: 20 MB, 200 pages, 1 000 000 characters, 10 s, 64 MB, 1 000 chunks, 120 s', () => {
    expect(DOCUMENT_LIMITS).toEqual({
      maxBytes: 20 * 1024 * 1024,
      maxPages: 200,
      maxTextLength: 1_000_000,
      timeoutMs: 10_000,
      maxHeapMb: 64,
      maxChunks: 1_000,
      indexingTimeoutMs: 120_000,
    });
  });
});

describe('checkPdfFile', () => {
  it('accepts a file that starts with the PDF signature', () => {
    expect(() => checkPdfFile(bytes('%PDF-1.7\n…'), limits)).not.toThrow();
  });

  it.each([
    ['a text file', 'Bonjour'],
    ['an empty file', ''],
    ['a file shorter than the signature', '%PD'],
    ['bytes before the signature', ' %PDF-1.7'],
    ['a lower-case signature', '%pdf-1.7'],
  ])('refuses %s (NOT_A_PDF)', (_case, content) => {
    expect(() => checkPdfFile(bytes(content), limits)).toThrow(
      expect.objectContaining({ code: 'NOT_A_PDF' }),
    );
  });

  it('accepts a file of exactly the maximum size', () => {
    expect(() => checkPdfFile(bytes(`%PDF-${'x'.repeat(95)}`), limits)).not.toThrow();
  });

  it('refuses a file one byte over the maximum size (FILE_TOO_LARGE), before the signature', () => {
    expect(() => checkPdfFile(bytes('x'.repeat(101)), limits)).toThrow(
      expect.objectContaining({ code: 'FILE_TOO_LARGE' }),
    );
  });
});

describe('checkPageCount', () => {
  it('accepts the maximum number of pages', () => {
    expect(() => checkPageCount(3, limits)).not.toThrow();
  });

  it('refuses one page more (TOO_MANY_PAGES)', () => {
    expect(() => checkPageCount(4, limits)).toThrow(
      expect.objectContaining({ code: 'TOO_MANY_PAGES' }),
    );
  });
});

describe('checkCopyAllowed', () => {
  it('accepts a PDF that allows copying', () => {
    expect(() => checkCopyAllowed(true)).not.toThrow();
  });

  it('refuses a PDF whose author forbids copying (COPY_NOT_ALLOWED)', () => {
    expect(() => checkCopyAllowed(false)).toThrow(
      expect.objectContaining({ code: 'COPY_NOT_ALLOWED' }),
    );
  });
});

describe('checkTextLength', () => {
  it('accepts exactly the maximum number of characters', () => {
    expect(() => checkTextLength(10, limits)).not.toThrow();
  });

  it('refuses one character more (TOO_MUCH_TEXT)', () => {
    expect(() => checkTextLength(11, limits)).toThrow(
      expect.objectContaining({ code: 'TOO_MUCH_TEXT' }),
    );
  });
});

describe('checkChunkCount', () => {
  it('accepts exactly the maximum number of chunks', () => {
    expect(() => checkChunkCount(2, limits)).not.toThrow();
  });

  it('refuses one chunk more (TOO_MUCH_TEXT)', () => {
    expect(() => checkChunkCount(3, limits)).toThrow(
      expect.objectContaining({ code: 'TOO_MUCH_TEXT' }),
    );
  });
});

describe('checkHasText', () => {
  it('accepts a document where only some pages are empty', () => {
    expect(() => checkHasText(['', 'Les boucles', '  '])).not.toThrow();
  });

  it('refuses a document whose pages are all empty or blank (NO_TEXT)', () => {
    expect(() => checkHasText(['', ' \n\t'])).toThrow(expect.objectContaining({ code: 'NO_TEXT' }));
  });
});

describe('pagesWithoutText', () => {
  it('gives the numbers of the empty or blank pages, in order', () => {
    const pages = [
      { page: 1, text: '' },
      { page: 2, text: 'Les boucles' },
      { page: 3, text: ' \n' },
    ];

    expect(pagesWithoutText(pages)).toEqual([1, 3]);
  });

  it('gives an empty list when every page has text', () => {
    expect(pagesWithoutText([{ page: 1, text: 'Texte' }])).toEqual([]);
  });
});
