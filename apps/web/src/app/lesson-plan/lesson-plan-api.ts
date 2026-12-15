import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { CreatedLessonPlan, LessonPlanProposal, LessonPlanRequest } from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

@Injectable({ providedIn: 'root' })
export class LessonPlanApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /**
   * Calls the LLM: from a few seconds to a minute or more (up to `MAX_CORRECTIONS` corrections).
   * An Observable, so that unsubscribing cancels the request (the server may still finish and save
   * it).
   */
  create(request: LessonPlanRequest): Observable<CreatedLessonPlan> {
    return this.http.post<CreatedLessonPlan>(`${this.apiUrl}/lesson-plans`, request);
  }

  /** The trainer's edit, before validation: the API checks it again and gives back its errors. */
  updateContent(generationId: string, proposal: LessonPlanProposal): Promise<CreatedLessonPlan> {
    return firstValueFrom(
      this.http.put<CreatedLessonPlan>(
        `${this.apiUrl}/lesson-plans/${encodeURIComponent(generationId)}/content`,
        proposal,
      ),
    );
  }
}
