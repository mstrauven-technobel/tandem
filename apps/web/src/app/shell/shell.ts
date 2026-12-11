import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageTitle } from '../page-title';
import { TrainerSession } from '../session/trainer-session';
import { Icon } from '../shared/icon';

/** An entry of the side menu. No link: its screen comes with a later increment (shown greyed). */
interface NavEntry {
  label: string;
  link?: string;
}

/**
 * The frame of every signed-in page: the side menu, the toolbar with the page name and the
 * trainer's menu, and the page itself in the router outlet.
 */
@Component({
  selector: 'app-shell',
  imports: [
    Icon,
    MatButtonModule,
    MatListModule,
    MatMenuModule,
    MatSidenavModule,
    MatToolbarModule,
    MatTooltipModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  // Outlined fields in every form of the signed-in pages, set once. Here rather than in
  // app.config: the form field code then stays out of the first download.
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly session = inject(TrainerSession);
  private readonly router = inject(Router);

  protected readonly trainer = this.session.trainer;
  protected readonly heading = inject(PageTitle).heading;

  protected readonly nav: readonly NavEntry[] = [
    // The list of generations needs its API route first.
    { label: 'Accueil' },
    { label: 'Nouvelle demande', link: '/requests/new' },
    // The new group until the list of groups exists (16d).
    { label: 'Groupes', link: '/groups/new' },
    // n° 23.
    { label: 'Supports de cours' },
  ];

  protected async switchTrainer(): Promise<void> {
    await this.session.close();
    await this.router.navigateByUrl('/select-trainer');
  }
}
