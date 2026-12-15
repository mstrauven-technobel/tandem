import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { TeachingMethodSummary, Trainer, TrainerPreferencesUpdate } from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** The routes of the preferences screen: the trainer is always the session's (A01). */
@Injectable({ providedIn: 'root' })
export class PreferencesApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** The catalogue of methods, code and name. */
  listTeachingMethods(): Observable<TeachingMethodSummary[]> {
    return this.http.get<TeachingMethodSummary[]>(`${this.apiUrl}/teaching-methods`);
  }

  /** Replaces every preference at once; the API gives back the profile. */
  updatePreferences(preferences: TrainerPreferencesUpdate): Promise<Trainer> {
    return firstValueFrom(
      this.http.put<Trainer>(`${this.apiUrl}/trainers/me/preferences`, preferences),
    );
  }
}
