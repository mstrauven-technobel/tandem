import { DatePipe, DOCUMENT } from '@angular/common';
import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { ApprovedGeneration } from '@tandem/schemas';
import { apiErrorMessage } from '../shared/api-error-message';
import { Icon } from '../shared/icon';
import { GenerationApi } from './generation-api';

/**
 * The trainer's validation around the preview of a generation, whatever its kind (ADR-0006): "Valider",
 * then "Imprimer" once approved. Printed before that, the page shows a sentence instead of the
 * generation (the print stylesheet hides it): nothing is printed without validation.
 */
@Component({
  selector: 'app-generation-review',
  imports: [DatePipe, Icon, MatButtonModule],
  templateUrl: './generation-review.html',
  styleUrl: './generation-review.scss',
})
export class GenerationReview {
  readonly generationId = input.required<string>();
  /** Once approved, the generation no longer changes: the page hides what would edit it. */
  readonly approved = output<ApprovedGeneration>();

  private readonly api = inject(GenerationApi);
  private readonly document = inject(DOCUMENT);

  /** Starts again with each new generation: a regenerated plan waits for its own validation. */
  protected readonly approval = linkedSignal<string, ApprovedGeneration | undefined>({
    source: this.generationId,
    computation: () => undefined,
  });
  protected readonly approving = signal(false);
  protected readonly errorMessage = linkedSignal({
    source: this.generationId,
    computation: () => '',
  });

  protected async approve(): Promise<void> {
    this.approving.set(true);
    this.errorMessage.set('');
    try {
      const approval = await this.api.approve(this.generationId());
      this.approval.set(approval);
      this.approved.emit(approval);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error));
    } finally {
      this.approving.set(false);
    }
  }

  /** The browser's print (ADR-0006, V1): the print stylesheet keeps only the generation. */
  protected print(): void {
    this.document.defaultView?.print();
  }
}
