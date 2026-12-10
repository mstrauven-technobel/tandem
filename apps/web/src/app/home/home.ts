import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router } from '@angular/router';
import { TrainerSession } from '../session/trainer-session';
import { TeachingMethodRequest } from '../teaching-method/teaching-method-request';

/** The signed-in trainer's page: the teaching method request, then its preview. */
@Component({
  selector: 'app-home',
  imports: [MatButtonModule, MatToolbarModule, TeachingMethodRequest],
  // Outlined fields in every form of the signed-in pages, set once. Here rather than in
  // app.config: the form field code then stays out of the first download.
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly session = inject(TrainerSession);
  private readonly router = inject(Router);

  protected readonly trainer = this.session.trainer;

  protected async switchTrainer(): Promise<void> {
    await this.session.close();
    await this.router.navigateByUrl('/select-trainer');
  }
}
