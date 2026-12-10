import type { Routes } from '@angular/router';
import { requireSession } from './session/require-session';
import { TrainerSelection } from './trainer-selection/trainer-selection';

export const routes: Routes = [
  { path: 'select-trainer', component: TrainerSelection, title: 'Tandem · Choix du formateur' },
  {
    path: '',
    // Loaded once signed in: the form and the preview stay out of the first download.
    loadComponent: () => import('./home/home').then((module) => module.Home),
    canActivate: [requireSession],
    title: 'Tandem',
  },
  { path: '**', redirectTo: '' },
];
