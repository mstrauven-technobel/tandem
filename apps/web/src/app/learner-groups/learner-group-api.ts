import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  Competency,
  GroupPersona,
  GroupProfileUpdate,
  LearnerGroup,
  NewLearnerGroup,
  TrainingCode,
} from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** The routes of the group screens. The API decides who may see what (A01). */
@Injectable({ providedIn: 'root' })
export class LearnerGroupApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** The typical groups (`data/personas.json`), the same for every trainer. */
  listGroupPersonas(): Observable<GroupPersona[]> {
    return this.http.get<GroupPersona[]>(`${this.apiUrl}/group-personas`);
  }

  /** The framework of a training the trainer teaches: what to tick, and the prerequisites. */
  listCompetencies(trainingCode: TrainingCode): Observable<Competency[]> {
    return this.http.get<Competency[]>(`${this.apiUrl}/competencies`, {
      params: { trainingCode },
    });
  }

  /** Version 1 of a new group. */
  create(group: NewLearnerGroup): Promise<LearnerGroup> {
    return firstValueFrom(this.http.post<LearnerGroup>(`${this.apiUrl}/learner-groups`, group));
  }

  /** The trainer's groups. */
  list(): Observable<LearnerGroup[]> {
    return this.http.get<LearnerGroup[]>(`${this.apiUrl}/learner-groups`);
  }

  /** One of the trainer's groups: another trainer's answers 404, like a missing one. */
  get(groupId: string): Observable<LearnerGroup> {
    return this.http.get<LearnerGroup>(
      `${this.apiUrl}/learner-groups/${encodeURIComponent(groupId)}`,
    );
  }

  /** The next version of a group's profile; 409 `VERSION_CONFLICT` if it changed meanwhile. */
  updateProfile(groupId: string, update: GroupProfileUpdate): Promise<LearnerGroup> {
    return firstValueFrom(
      this.http.put<LearnerGroup>(
        `${this.apiUrl}/learner-groups/${encodeURIComponent(groupId)}/profile`,
        update,
      ),
    );
  }

  /** Deletes one of the trainer's groups, before the end-of-session purge. */
  delete(groupId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.apiUrl}/learner-groups/${encodeURIComponent(groupId)}`),
    );
  }
}
