import { DatePipe } from '@angular/common';
import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { ApprovedGeneration } from '@tandem/schemas';
import { apiErrorMessage } from '../../shared/api-error-message';
import { Icon } from '../../shared/icon';
import { GenerationApi } from '../generation-api';

/**
 * The trainer's validation around the preview of a generation, whatever its kind (ADR-0006):
 * "Valider", then the date of the validation. No print in the V1 (ADR-0006, revision of 2026-12-14).
 */
@Component({
  selector: 'app-generation-review',
  imports: [DatePipe, Icon, MatButtonModule],
  templateUrl: './generation-review.html',
  styleUrl: './generation-review.scss',
})
export class GenerationReview {
  readonly generationId = input.required<string>();
  /** Solutions the trainer has not checked yet: the validation waits for them (OWASP LLM09). */
  readonly toVerifyCount = input(0);
  /** Set when the generation was approved before it was shown: read again after a reload. */
  readonly validatedAt = input<string | null>(null);
  /** Once approved, the generation no longer changes: the page hides what would edit it. */
  readonly approved = output<ApprovedGeneration>();

  private readonly api = inject(GenerationApi);

  /** The date of the validation. Starts again with each generation shown, from its own. */
  protected readonly validatedOn = linkedSignal({
    source: () => ({ generationId: this.generationId(), validatedAt: this.validatedAt() }),
    computation: ({ validatedAt }) => validatedAt,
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
      this.validatedOn.set(approval.validatedAt);
      this.approved.emit(approval);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error));
    } finally {
      this.approving.set(false);
    }
  }
}
