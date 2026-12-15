import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Trainer } from '@tandem/schemas';
import type { Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** The signed-in trainer's own profile: the API reads the trainer from the session, never from the front (A01). */
@Injectable({ providedIn: 'root' })
export class TrainerApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** The trainings they teach and their preferences. */
  getTrainer(): Observable<Trainer> {
    return this.http.get<Trainer>(`${this.apiUrl}/trainers/me`);
  }
}
