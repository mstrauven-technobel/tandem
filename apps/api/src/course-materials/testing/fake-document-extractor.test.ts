import { describe, expect, it } from 'vitest';
import { FakeDocumentExtractor } from './fake-document-extractor.js';

describe('FakeDocumentExtractor', () => {
  it('returns the pages it was given, numbered from 1, and records the bytes', async () => {
    const fake = FakeDocumentExtractor.withPages('Un', 'Deux');
    const file = new Uint8Array([1, 2, 3]);

    await expect(fake.extract(file)).resolves.toEqual({
      pageCount: 2,
      pages: [
        { page: 1, text: 'Un' },
        { page: 2, text: 'Deux' },
      ],
    });
    expect(fake.calls).toEqual([file]);
  });

  it('rejects with the closed error it was given, as the real adapter does', async () => {
    await expect(new FakeDocumentExtractor('ENCRYPTED').extract(new Uint8Array())).rejects.toEqual(
      expect.objectContaining({ name: 'DocumentExtractionError', code: 'ENCRYPTED' }),
    );
  });
});
