import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { CreatedLessonPlan, LessonPlanRequest } from '@tandem/schemas';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../api-url';

@Injectable({ providedIn: 'root' })
export class LessonPlanApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** Calls the LLM: from a few seconds to a minute or more (up to 3 corrections). */
  create(request: LessonPlanRequest): Promise<CreatedLessonPlan> {
    return firstValueFrom(
      this.http.post<CreatedLessonPlan>(`${this.apiUrl}/lesson-plans`, request),
    );
  }
}
