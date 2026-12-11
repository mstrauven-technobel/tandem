import { DatePipe, DOCUMENT } from '@angular/common';
import { Component, inject, input, linkedSignal, signal } from '@angular/core';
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
      this.approval.set(await this.api.approve(this.generationId()));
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
