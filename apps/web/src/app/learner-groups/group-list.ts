import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { RouterLink } from '@angular/router';
import { PROFILE_RETENTION_MONTHS } from '@tandem/schemas';
import { apiErrorMessage } from '../shared/api-error-message';
import { LearnerGroupApi } from './learner-group-api';

/**
 * The trainer's groups, each opening its profile. The API sends only the trainer's own (A01). A
 * group has no name yet: it is told apart by its training, the end of its session and its size.
 */
@Component({
  selector: 'app-group-list',
  imports: [DatePipe, MatButtonModule, MatListModule, RouterLink],
  templateUrl: './group-list.html',
  styleUrl: './group-list.scss',
})
export class GroupList {
  private readonly api = inject(LearnerGroupApi);

  protected readonly groups = rxResource({ stream: () => this.api.list() });
  protected readonly retentionMonths = PROFILE_RETENTION_MONTHS;
  protected readonly apiErrorMessage = apiErrorMessage;
}
