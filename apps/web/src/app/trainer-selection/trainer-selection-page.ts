import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Router } from '@angular/router';
import type { TrainerIdentity } from '@tandem/schemas';
import { catchError, of } from 'rxjs';
import { TrainerSession } from '../session/trainer-session';

/** Simulated sign-in (CA12, ADR-0009): the trainer picks a fictitious identity. */
@Component({
  selector: 'app-trainer-selection-page',
  imports: [MatButtonModule, MatCardModule],
  templateUrl: './trainer-selection-page.html',
  styleUrl: './trainer-selection-page.scss',
})
export class TrainerSelectionPage {
  private readonly session = inject(TrainerSession);
  private readonly router = inject(Router);

  protected readonly loadFailed = signal(false);
  protected readonly openFailed = signal(false);
  protected readonly opening = signal(false);
  protected readonly trainers = toSignal(
    this.session.listTrainers().pipe(
      catchError(() => {
        this.loadFailed.set(true);
        return of([]);
      }),
    ),
  );

  protected async choose(trainer: TrainerIdentity): Promise<void> {
    this.opening.set(true);
    this.openFailed.set(false);
    try {
      await this.session.open(trainer.trainerId);
      await this.router.navigateByUrl('/');
    } catch {
      this.openFailed.set(true);
    } finally {
      this.opening.set(false);
    }
  }
}
