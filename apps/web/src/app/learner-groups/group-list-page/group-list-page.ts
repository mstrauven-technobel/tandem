import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { PROFILE_RETENTION_MONTHS } from '@tandem/schemas';
import { apiErrorMessage } from '../../shared/api-error-message';
import { Icon } from '../../shared/icon';
import { LearnerGroupApi } from '../learner-group-api';

/**
 * The trainer's groups, each opening its profile. The API sends only the trainer's own (A01). A
 * group has no name yet: it is told apart by its training, the end of its session and its size.
 */
@Component({
  selector: 'app-group-list-page',
  imports: [
    DatePipe,
    Icon,
    MatButtonModule,
    MatCardModule,
    MatListModule,
    MatTooltipModule,
    RouterLink,
  ],
  templateUrl: './group-list-page.html',
  styleUrl: './group-list-page.scss',
})
export class GroupListPage {
  private readonly api = inject(LearnerGroupApi);

  protected readonly groups = rxResource({ stream: () => this.api.list() });
  protected readonly retention = `Conservé jusqu’à la fin de la session + ${PROFILE_RETENTION_MONTHS} mois, puis supprimé. Effectifs agrégés uniquement, aucune donnée individuelle.`;
  protected readonly apiErrorMessage = apiErrorMessage;
}
