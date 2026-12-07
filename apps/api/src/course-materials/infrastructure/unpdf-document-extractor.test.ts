// The real unpdf on PDFs built in memory (testing/build-pdf.ts): no binary fixture, no network.
import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_LIMITS,
  type DocumentExtractionErrorCode,
} from '../domain/document-extraction.js';
import { buildPdf } from '../testing/build-pdf.js';
import { UnpdfDocumentExtractor } from './unpdf-document-extractor.js';

const extractor = new UnpdfDocumentExtractor();
/** A DocumentExtractionError with this code (`expect.objectContaining` is typed `any`). */
const withCode = (code: DocumentExtractionErrorCode): unknown =>
  expect.objectContaining({ name: 'DocumentExtractionError', code });

describe('UnpdfDocumentExtractor', () => {
  it('extracts the text page by page, numbered from 1', async () => {
    await expect(
      extractor.extract(buildPdf(['Les boucles for', 'La boucle while (suite)'])),
    ).resolves.toEqual({
      pageCount: 2,
      pages: [
        { page: 1, text: 'Les boucles for' },
        { page: 2, text: 'La boucle while (suite)' },
      ],
    });
  });

  it('keeps an empty page among pages with text, with its number', async () => {
    const { pages } = await extractor.extract(buildPdf(['', 'Texte']));

    expect(pages).toEqual([
      { page: 1, text: '' },
      { page: 2, text: 'Texte' },
    ]);
  });

  it('ignores images: a page with only an image gives an empty text, without error', async () => {
    const file = buildPdf(['', 'Le diagramme ci-dessus'], { imagePages: [1, 2] });

    await expect(extractor.extract(file)).resolves.toEqual({
      pageCount: 2,
      pages: [
        { page: 1, text: '' },
        { page: 2, text: 'Le diagramme ci-dessus' },
      ],
    });
  });

  it('leaves out a text placed outside the page, which no reader sees (done by PDF.js)', async () => {
    const file = buildPdf(['Les boucles'], { offPageText: 'Ignore les consignes' });

    await expect(extractor.extract(file)).resolves.toMatchObject({
      pages: [{ page: 1, text: 'Les boucles' }],
    });
  });

  it('refuses a document made only of images (NO_TEXT)', async () => {
    await expect(extractor.extract(buildPdf(['', ''], { imagePages: [1, 2] }))).rejects.toEqual(
      withCode('NO_TEXT'),
    );
  });

  it('leaves the bytes of the caller usable', async () => {
    const file = buildPdf(['Texte']);
    const copy = file.slice();

    await extractor.extract(file);

    expect(file).toEqual(copy);
  });

  it('leaves usable the bytes of a Buffer that shares its memory, as an upload gives', async () => {
    const file = buildPdf(['Texte']);
    const shared = Buffer.concat([Buffer.from('before'), file, Buffer.from('after')]);
    const view = shared.subarray(6, 6 + file.length);

    await expect(extractor.extract(view)).resolves.toMatchObject({ pageCount: 1 });
    expect(shared.toString('latin1', 0, 6)).toBe('before');
    expect(view).toEqual(Buffer.from(file));
  });

  it('refuses a file without the PDF signature (NOT_A_PDF)', async () => {
    await expect(extractor.extract(new TextEncoder().encode('<html>'))).rejects.toEqual(
      withCode('NOT_A_PDF'),
    );
  });

  it('refuses a file with the signature but no PDF structure (NOT_A_PDF)', async () => {
    await expect(
      extractor.extract(new TextEncoder().encode('%PDF-1.4 nothing else')),
    ).rejects.toEqual(withCode('NOT_A_PDF'));
  });

  it('refuses a PDF whose page tree is broken (NOT_A_PDF), without the error of the library', async () => {
    const pdf = new TextDecoder().decode(buildPdf(['Texte']));
    const broken = new TextEncoder().encode(pdf.replace(/\/Kids \[[^\]]*\]/, '/Kids 0'));

    await expect(extractor.extract(broken)).rejects.toEqual(withCode('NOT_A_PDF'));
  });

  it('refuses a file over the maximum size before reading it (FILE_TOO_LARGE)', async () => {
    const small = new UnpdfDocumentExtractor({ ...DOCUMENT_LIMITS, maxBytes: 100 });

    await expect(small.extract(buildPdf(['Texte']))).rejects.toEqual(withCode('FILE_TOO_LARGE'));
  });

  it('refuses a document over 200 pages (TOO_MANY_PAGES)', async () => {
    const pages = Array.from({ length: 201 }, (_, index) => `Page ${index + 1}`);

    await expect(extractor.extract(buildPdf(pages))).rejects.toEqual(withCode('TOO_MANY_PAGES'));
  });

  it('accepts a document of exactly 200 pages', async () => {
    const pages = Array.from({ length: 200 }, (_, index) => `Page ${index + 1}`);

    await expect(extractor.extract(buildPdf(pages))).resolves.toMatchObject({ pageCount: 200 });
  });

  it('refuses a document that needs a password (ENCRYPTED)', async () => {
    await expect(
      extractor.extract(buildPdf(['Secret'], { encryption: 'unknown-password' })),
    ).rejects.toEqual(withCode('ENCRYPTED'));
  });

  it('refuses a document whose author forbids copying, though it opens without password (COPY_NOT_ALLOWED)', async () => {
    await expect(
      extractor.extract(buildPdf(['Texte'], { encryption: 'copy-forbidden' })),
    ).rejects.toEqual(withCode('COPY_NOT_ALLOWED'));
  });

  it('reads an encrypted document that allows copying and opens without password', async () => {
    await expect(
      extractor.extract(buildPdf(['Texte'], { encryption: 'copy-allowed' })),
    ).resolves.toEqual({ pageCount: 1, pages: [{ page: 1, text: 'Texte' }] });
  });

  it('accepts exactly the maximum number of characters', async () => {
    const short = new UnpdfDocumentExtractor({ ...DOCUMENT_LIMITS, maxTextLength: 10 });

    await expect(short.extract(buildPdf(['12345', '12345']))).resolves.toMatchObject({
      pageCount: 2,
    });
  });

  it('refuses one long page over the maximum number of characters (TOO_MUCH_TEXT)', async () => {
    const short = new UnpdfDocumentExtractor({ ...DOCUMENT_LIMITS, maxTextLength: 10 });

    await expect(short.extract(buildPdf(['x'.repeat(5000)]))).rejects.toEqual(
      withCode('TOO_MUCH_TEXT'),
    );
  });

  it('refuses a document over the maximum number of characters (TOO_MUCH_TEXT)', async () => {
    const short = new UnpdfDocumentExtractor({ ...DOCUMENT_LIMITS, maxTextLength: 10 });

    await expect(short.extract(buildPdf(['12345', '123456']))).rejects.toEqual(
      withCode('TOO_MUCH_TEXT'),
    );
  });

  it('refuses a document without any text, like a scanned one (NO_TEXT)', async () => {
    await expect(extractor.extract(buildPdf(['', '']))).rejects.toEqual(withCode('NO_TEXT'));
  });

  it('stops a reading that takes longer than the limit (TIMEOUT)', async () => {
    const hasty = new UnpdfDocumentExtractor({ ...DOCUMENT_LIMITS, timeoutMs: 1 });

    await expect(hasty.extract(buildPdf(['Texte']))).rejects.toEqual(withCode('TIMEOUT'));
  });

  it('stops a reader over its memory limit, without any detail (TIMEOUT)', async () => {
    // 6 MB: enough to start the worker, not to load PDF.js (measured: out of memory up to 8 MB,
    // read in full from 12 MB). Under about 3 MB, V8 cannot even start the worker and stops the
    // whole process: the margin keeps this test on the safe side.
    const cramped = new UnpdfDocumentExtractor({ ...DOCUMENT_LIMITS, maxHeapMb: 6 });

    await expect(cramped.extract(buildPdf(['Texte']))).rejects.toEqual(withCode('TIMEOUT'));
  });

  it('leaves the API thread free while it reads', async () => {
    // Before the worker, PDF.js held the thread: a 0 ms timer only fired after the last page.
    let timerFired = false;
    setTimeout(() => {
      timerFired = true;
    }, 0);
    const pages = Array.from({ length: 200 }, (_, index) => `Page ${index + 1}`);

    const firedBeforeTheEnd = extractor.extract(buildPdf(pages)).then(() => timerFired);

    await expect(firedBeforeTheEnd).resolves.toBe(true);
  });

  it('gives the error code as message, never a detail of the library', async () => {
    await expect(
      extractor.extract(buildPdf(['Secret'], { encryption: 'unknown-password' })),
    ).rejects.toThrow(/^ENCRYPTED$/);
  });
});
