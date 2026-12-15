import { describe, expect, it } from 'vitest';
import { sourceLabel } from './source-label';

describe('sourceLabel', () => {
  it('names a section of a course material with its version', () => {
    expect(
      sourceLabel({ kind: 'MATERIAL', materialId: 'dev-loops', version: 2, sectionId: 'for' }),
    ).toBe('Support dev-loops, version 2, section for');
  });

  it('names a page of an imported document', () => {
    expect(sourceLabel({ kind: 'DOCUMENT', documentId: 'doc-1', page: 4 })).toBe(
      'Document doc-1, page 4',
    );
  });
});
