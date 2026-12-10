import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  CreatedTeachingMethod,
  LearnerGroup,
  Trainer,
  TeachingMethodRequest,
} from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** The routes the teaching method request needs. The API decides who may see what (A01). */
@Injectable({ providedIn: 'root' })
export class TeachingMethodApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** The signed-in trainer's own profile: the trainings they teach. */
  myProfile(): Observable<Trainer> {
    return this.http.get<Trainer>(`${this.apiUrl}/trainers/me`);
  }

  /** The signed-in trainer's groups, the only ones the API returns. */
  myGroups(): Observable<LearnerGroup[]> {
    return this.http.get<LearnerGroup[]>(`${this.apiUrl}/learner-groups`);
  }

  /** Calls the LLM: from a few seconds to a minute or more (up to 3 corrections). */
  create(request: TeachingMethodRequest): Promise<CreatedTeachingMethod> {
    return firstValueFrom(
      this.http.post<CreatedTeachingMethod>(`${this.apiUrl}/teaching-methods`, request),
    );
  }
}
