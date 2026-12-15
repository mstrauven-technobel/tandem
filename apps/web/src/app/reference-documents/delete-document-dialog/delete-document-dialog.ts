import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import type { GenerationKind, ReferenceDocumentSummary } from '@tandem/schemas';
import { apiErrorMessage } from '../../shared/api-error-message';
import { ReferenceDocumentApi } from '../reference-document-api';

/** As on the result page; a course material cannot cite a PDF yet (n° 24). */
const KIND_LABELS: Partial<Record<GenerationKind, string>> = {
  TEACHING_METHOD: 'Fiche méthode',
  LESSON_PLAN: 'Plan de cours',
};

/**
 * Asks before a deletion, a logical one, and tells what it changes (ADR-0005): the generations
 * that cite the
 * document keep their sources. The trainer's own are listed, the others' only counted. Closes with
 * `true` on confirmation; until the citations are known, « Retirer » stays disabled.
 */
@Component({
  selector: 'app-delete-document-dialog',
  imports: [DatePipe, MatButtonModule, MatDialogModule, MatProgressBarModule, RouterLink],
  templateUrl: './delete-document-dialog.html',
  styleUrl: './delete-document-dialog.scss',
})
export class DeleteDocumentDialog {
  protected readonly document = inject<ReferenceDocumentSummary>(MAT_DIALOG_DATA);
  private readonly api = inject(ReferenceDocumentApi);

  protected readonly citations = rxResource({
    stream: () => this.api.citations(this.document.documentId),
  });
  protected readonly kindLabels = KIND_LABELS;
  protected readonly apiErrorMessage = apiErrorMessage;
}
