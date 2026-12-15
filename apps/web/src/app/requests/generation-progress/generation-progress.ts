import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Icon } from '../../shared/icon';
import { generatingLabel, type RequestKind } from '../new-request-model';

/** Where the request is once sent: still generating, or failed. The page decides what follows. */
export type GenerationPhase = 'GENERATING' | 'FAILED';

/**
 * The generation running, then its failure, in the form's place. Keeps no state: the page cancels,
 * goes back to the form or sends again.
 */
@Component({
  selector: 'app-generation-progress',
  imports: [Icon, MatButtonModule, MatCardModule, MatProgressBarModule],
  templateUrl: './generation-progress.html',
  styleUrl: './generation-progress.scss',
})
export class GenerationProgress {
  readonly phase = input.required<GenerationPhase>();
  readonly kind = input.required<RequestKind | ''>();
  /** The failure, as `apiErrorMessage` wrote it. */
  readonly errorMessage = input('');

  readonly cancelRequested = output();
  readonly editRequested = output();
  readonly retryRequested = output();

  protected readonly generatingLabel = computed(() => generatingLabel(this.kind()));
}
