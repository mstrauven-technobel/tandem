import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  ApprovedGeneration,
  GenerationDetail,
  GenerationSummary,
  SolutionStatus,
} from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** What the trainer does with a generation of any kind. The API checks it is theirs (A01). */
@Injectable({ providedIn: 'root' })
export class GenerationApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** The trainer's generations, most recent first, without their content. */
  list(): Observable<GenerationSummary[]> {
    return this.http.get<GenerationSummary[]>(`${this.apiUrl}/generations`);
  }

  /** A generation read again, as it was created, with its status. */
  get(generationId: string): Observable<GenerationDetail> {
    return this.http.get<GenerationDetail>(
      `${this.apiUrl}/generations/${encodeURIComponent(generationId)}`,
    );
  }

  approve(generationId: string): Promise<ApprovedGeneration> {
    return firstValueFrom(
      this.http.post<ApprovedGeneration>(
        `${this.apiUrl}/generations/${encodeURIComponent(generationId)}/approve`,
        null,
      ),
    );
  }

  /** Checks or unchecks the solution of one exercise of a card; `exerciseNumber` counts from 1. */
  updateSolutionStatus(
    generationId: string,
    exerciseNumber: number,
    solutionStatus: SolutionStatus,
  ): Promise<void> {
    return firstValueFrom(
      this.http.put<void>(
        `${this.apiUrl}/generations/${encodeURIComponent(generationId)}/exercises/${exerciseNumber}/solution-status`,
        { solutionStatus },
      ),
    );
  }
}
