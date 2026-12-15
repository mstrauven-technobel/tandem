import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MAT_SNACK_BAR_DEFAULT_OPTIONS, MatSnackBar } from '@angular/material/snack-bar';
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
  // Set once for the signed-in pages, here rather than in app.config: the form field and snack bar
  // code then stays out of the first download (budget of 500 kB).
  // - Outlined fields in every form.
  // - Every confirmation (« Profil enregistré. »…) closes by itself after 5 s. MatSnackBar is
  //   provided again here: the one of the root would not see options given below it.
  providers: [
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
    MatSnackBar,
    { provide: MAT_SNACK_BAR_DEFAULT_OPTIONS, useValue: { duration: 5000 } },
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly session = inject(TrainerSession);
  private readonly router = inject(Router);

  protected readonly trainer = this.session.trainer;
  protected readonly heading = inject(PageTitle).heading;

  protected readonly nav: readonly NavEntry[] = [
    { label: 'Accueil', link: '/' },
    { label: 'Nouvelle demande', link: '/requests/new' },
    { label: 'Groupes', link: '/groups' },
    // The imported PDF (ADR-0005): the name a trainer looks for.
    { label: 'Documents de référence', link: '/reference-documents' },
  ];

  protected async switchTrainer(): Promise<void> {
    await this.session.close();
    await this.router.navigateByUrl('/select-trainer');
  }
}
