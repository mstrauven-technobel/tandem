import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  Competency,
  GroupPersona,
  LearnerGroup,
  NewLearnerGroup,
  TrainingCode,
} from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** The routes the group profile form needs. The API decides who may see what (A01). */
@Injectable({ providedIn: 'root' })
export class LearnerGroupApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** The 5 typical groups, the same for every trainer. */
  personas(): Observable<GroupPersona[]> {
    return this.http.get<GroupPersona[]>(`${this.apiUrl}/group-personas`);
  }

  /** The framework of a training the trainer teaches: what to tick, and the prerequisites. */
  competencies(trainingCode: TrainingCode): Observable<Competency[]> {
    return this.http.get<Competency[]>(`${this.apiUrl}/competencies`, {
      params: { trainingCode },
    });
  }

  /** Version 1 of a new group. */
  create(group: NewLearnerGroup): Promise<LearnerGroup> {
    return firstValueFrom(this.http.post<LearnerGroup>(`${this.apiUrl}/learner-groups`, group));
  }
}
