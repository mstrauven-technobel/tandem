import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type { GenerationSource, RemainingError, TeachingMethodProposal } from '@tandem/schemas';
import { remainingErrorMessage } from './remaining-error-message';

/**
 * The card as the LLM wrote it, waiting for the trainer's validation. Every text of the LLM goes
 * through interpolation, which escapes it: never innerHTML (OWASP LLM05).
 */
@Component({
  selector: 'app-teaching-method-preview',
  imports: [MatCardModule],
  templateUrl: './teaching-method-preview.html',
  styleUrl: './teaching-method-preview.scss',
})
export class TeachingMethodPreview {
  readonly card = input.required<TeachingMethodProposal>();
  readonly remainingErrors = input.required<readonly RemainingError[]>();

  protected readonly errorMessages = computed(() =>
    this.remainingErrors().map(remainingErrorMessage),
  );
  protected readonly totalMin = computed(() =>
    this.card().steps.reduce((total, step) => total + step.durationMin, 0),
  );
  protected readonly justificationSources = computed(() =>
    this.card().justification.sources.map(sourceLabel),
  );
  protected readonly sections = computed(() =>
    this.card().content.map((section) => ({
      ...section,
      sourceLabels: section.sources.map(sourceLabel),
    })),
  );
}

export function sourceLabel(source: GenerationSource): string {
  return source.kind === 'MATERIAL'
    ? `Support ${source.materialId}, version ${source.version}, section ${source.sectionId}`
    : `Document ${source.documentId}, page ${source.page}`;
}
