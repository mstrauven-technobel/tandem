import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ApprovedGeneration } from '@tandem/schemas';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../api-url';

/** What the trainer does with a generation of any kind. The API checks it is theirs (A01). */
@Injectable({ providedIn: 'root' })
export class GenerationApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  approve(generationId: string): Promise<ApprovedGeneration> {
    return firstValueFrom(
      this.http.post<ApprovedGeneration>(
        `${this.apiUrl}/generations/${encodeURIComponent(generationId)}/approve`,
        null,
      ),
    );
  }
}
