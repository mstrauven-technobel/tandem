import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { apiErrorMessage } from '../shared/api-error-message';
import { Icon } from '../shared/icon';
import { pageList } from './page-list';
import { ReferenceDocumentApi } from './reference-document-api';

/**
 * The imported PDF still active in the trainings the trainer teaches (ADR-0005). Shown under
 * « Supports de cours », the name a trainer looks for; `ReferenceDocument` in the code (glossary).
 */
@Component({
  selector: 'app-reference-document-list',
  imports: [
    DatePipe,
    Icon,
    MatButtonModule,
    MatCardModule,
    MatProgressBarModule,
    MatTableModule,
    RouterLink,
  ],
  templateUrl: './reference-document-list.html',
  styleUrl: './reference-document-list.scss',
})
export class ReferenceDocumentList {
  private readonly api = inject(ReferenceDocumentApi);

  protected readonly documents = rxResource({ stream: () => this.api.list() });
  protected readonly columns = ['title', 'training', 'pages', 'flagged', 'createdAt'];
  protected readonly apiErrorMessage = apiErrorMessage;
  protected readonly pageList = pageList;
}
