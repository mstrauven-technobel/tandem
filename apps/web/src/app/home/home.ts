import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router } from '@angular/router';
import { TrainerSession } from '../session/trainer-session';

/** The signed-in trainer's page; the teaching method request comes with n° 14b. */
@Component({
  selector: 'app-home',
  imports: [MatButtonModule, MatToolbarModule],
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
