import type { GenerationSource } from '@tandem/schemas';

/** A cited source, as the trainer reads it under a card or a plan. */
export function sourceLabel(source: GenerationSource): string {
  return source.kind === 'MATERIAL'
    ? `Support ${source.materialId}, version ${source.version}, section ${source.sectionId}`
    : `Document ${source.documentId}, page ${source.page}`;
}
