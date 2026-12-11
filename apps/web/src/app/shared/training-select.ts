import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, model, type OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FormValueControl } from '@angular/forms/signals';
import { MatChipsModule } from '@angular/material/chips';
import type { Trainer, TrainingCode } from '@tandem/schemas';
import { API_URL } from '../api-url';
import { apiErrorMessage } from './api-error-message';

/**
 * The trainings the signed-in trainer teaches, as chips to pick one: shared by every form. Bound
 * with `[formField]` like a native field (`FormValueControl`: a `value` model). A trainer who
 * teaches only one training gets it chosen. '' means "not chosen": no null in a signal form.
 */
@Component({
  selector: 'app-training-select',
  imports: [MatChipsModule],
  template: `
    <mat-chip-listbox aria-label="Formation" [value]="value()" (change)="choose($event.value)">
      @for (code of trainings(); track code) {
        <mat-chip-option [value]="code">{{ code }}</mat-chip-option>
      }
    </mat-chip-listbox>
    @if (loadError()) {
      <p class="text-error">{{ loadError() }}</p>
    }
  `,
})
export class TrainingSelect implements FormValueControl<TrainingCode | ''>, OnInit {
  readonly value = model<TrainingCode | ''>('');

  protected readonly trainings = signal<readonly TrainingCode[]>([]);
  protected readonly loadError = signal('');

  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * In `ngOnInit`, not the constructor: choosing the only training writes `value`, which the
   * `[formField]` directive reads back, and its input is set only once the host is initialized
   * (NG0950 otherwise).
   */
  ngOnInit(): void {
    // The trainer's own profile: the API returns only the trainings they teach (A01).
    this.http
      .get<Trainer>(`${this.apiUrl}/trainers/me`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ trainings }) => {
          this.trainings.set(trainings);
          const [only] = trainings;
          if (trainings.length === 1 && only) this.value.set(only);
        },
        error: (error: unknown) => this.loadError.set(apiErrorMessage(error)),
      });
  }

  /** A click on the chosen chip unselects it: `undefined`, kept as '' ("not chosen"). */
  protected choose(code: TrainingCode | undefined): void {
    this.value.set(code ?? '');
  }
}
