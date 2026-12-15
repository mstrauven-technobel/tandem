import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import type { ReferenceDocumentSummary } from '@tandem/schemas';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../shared/api-error-message';
import { Icon } from '../../shared/icon';
import { pageList } from '../page-list';
import { ReferenceDocumentApi } from '../reference-document-api';
import { DeleteDocumentDialog } from '../delete-document-dialog/delete-document-dialog';

/**
 * The imported PDF still active in the trainings the trainer teaches (ADR-0005). Shown under
 * « Documents de référence », the name of the code (`ReferenceDocument`, glossary): « support de
 * cours » is what Tandem generates from them.
 * Each can be deleted (logically), after a dialog that shows the generations citing it.
 */
@Component({
  selector: 'app-reference-document-list-page',
  imports: [
    DatePipe,
    Icon,
    MatButtonModule,
    MatCardModule,
    MatProgressBarModule,
    MatTableModule,
    MatTooltipModule,
    RouterLink,
  ],
  templateUrl: './reference-document-list-page.html',
  styleUrl: './reference-document-list-page.scss',
})
export class ReferenceDocumentListPage {
  private readonly api = inject(ReferenceDocumentApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly documents = rxResource({ stream: () => this.api.list() });
  protected readonly columns = ['title', 'training', 'pages', 'flagged', 'createdAt', 'actions'];
  protected readonly apiErrorMessage = apiErrorMessage;
  protected readonly pageList = pageList;

  /** The document being deleted: its button is disabled meanwhile. */
  protected readonly deleting = signal<string | undefined>(undefined);
  protected readonly errorMessage = signal('');

  protected async delete(document: ReferenceDocumentSummary): Promise<void> {
    const confirmed = await firstValueFrom(
      this.dialog
        .open<DeleteDocumentDialog, ReferenceDocumentSummary, boolean>(DeleteDocumentDialog, {
          data: document,
          maxWidth: '36rem',
        })
        .afterClosed(),
    );
    if (confirmed !== true) return;
    this.deleting.set(document.documentId);
    this.errorMessage.set('');
    try {
      await this.api.delete(document.documentId);
      this.snackBar.open('Document retiré.', 'OK');
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error));
    } finally {
      this.deleting.set(undefined);
      // Read again in every case: deleted here or elsewhere, the list shows what the API holds.
      this.documents.reload();
    }
  }
}
