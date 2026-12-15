import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import type { TrainerIdentity } from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

/**
 * The current trainer, as the API knows it (simulated sign-in, ADR-0009). The cookie is httpOnly:
 * the front never reads it, it asks the API who is signed in.
 */
@Injectable({ providedIn: 'root' })
export class TrainerSession {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** `undefined` until the API was asked; `null` when there is no session. */
  private readonly current = signal<TrainerIdentity | null | undefined>(undefined);
  readonly trainer = this.current.asReadonly();

  /** The fictitious trainers to choose from: id and name only. */
  listTrainers(): Observable<TrainerIdentity[]> {
    return this.http.get<TrainerIdentity[]>(`${this.apiUrl}/session/trainers`);
  }

  async open(trainerId: string): Promise<void> {
    await firstValueFrom(this.http.post<void>(`${this.apiUrl}/session`, { trainerId }));
    this.current.set(await this.getCurrentTrainer());
  }

  /** Asks the API once per page load; a 401 means "no session", any other error is a real one. */
  async restore(): Promise<TrainerIdentity | null> {
    if (this.current() === undefined) {
      try {
        this.current.set(await this.getCurrentTrainer());
      } catch (error) {
        if (!(error instanceof HttpErrorResponse && error.status === 401)) throw error;
        this.current.set(null);
      }
    }
    return this.current() ?? null;
  }

  async close(): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.apiUrl}/session`));
    this.current.set(null);
  }

  private getCurrentTrainer(): Promise<TrainerIdentity> {
    return firstValueFrom(this.http.get<TrainerIdentity>(`${this.apiUrl}/session`));
  }
}
