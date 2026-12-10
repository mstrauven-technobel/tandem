import type { Routes } from '@angular/router';
import { Home } from './home/home';
import { requireSession } from './session/require-session';
import { TrainerSelection } from './trainer-selection/trainer-selection';

export const routes: Routes = [
  { path: 'select-trainer', component: TrainerSelection, title: 'Tandem · Choix du formateur' },
  { path: '', component: Home, canActivate: [requireSession], title: 'Tandem' },
  { path: '**', redirectTo: '' },
];
