import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  Confidentiality,
  ReferenceDocumentCitations,
  ReferenceDocumentImportResult,
  ReferenceDocumentSummary,
  TrainingCode,
} from '@tandem/schemas';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** What the import form sends with the file. */
export interface ReferenceDocumentUpload {
  file: File;
  title: string;
  trainingCode: TrainingCode;
  confidentiality: Confidentiality;
}

/** The routes of the imported PDF (ADR-0005). The API decides which trainings may be seen (A01). */
@Injectable({ providedIn: 'root' })
export class ReferenceDocumentApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** The active documents of the trainings the trainer teaches, most recent first. */
  list(): Observable<ReferenceDocumentSummary[]> {
    return this.http.get<ReferenceDocumentSummary[]>(`${this.apiUrl}/reference-documents`);
  }

  /**
   * One PDF, as multipart: the browser sets the content type and its boundary. Sent only once the
   * trainer has ticked the attestation, hence `containsNoPersonalData` always 'true'.
   */
  import(upload: ReferenceDocumentUpload): Promise<ReferenceDocumentImportResult> {
    const form = new FormData();
    form.append('title', upload.title);
    form.append('trainingCode', upload.trainingCode);
    form.append('confidentiality', upload.confidentiality);
    form.append('containsNoPersonalData', 'true');
    form.append('file', upload.file);
    return firstValueFrom(
      this.http.post<ReferenceDocumentImportResult>(`${this.apiUrl}/reference-documents`, form),
    );
  }

  /** The generations that cite a document: the trainer's own, and the number of the others'. */
  listCitations(documentId: string): Observable<ReferenceDocumentCitations> {
    return this.http.get<ReferenceDocumentCitations>(
      `${this.apiUrl}/reference-documents/${encodeURIComponent(documentId)}/citations`,
    );
  }

  /**
   * Deletes a document, logically: no longer searched, its row kept for the generations that cite
   * it, reactivated by a reimport of the same file.
   */
  delete(documentId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(
        `${this.apiUrl}/reference-documents/${encodeURIComponent(documentId)}`,
      ),
    );
  }
}
