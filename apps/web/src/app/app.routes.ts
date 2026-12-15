import type { Routes } from '@angular/router';
import { requireSession } from './session/require-session';
import { TrainerSelection } from './trainer-selection/trainer-selection';

// Each `title` is the page name, shown in the toolbar and the browser tab (PageTitle).
export const routes: Routes = [
  { path: 'select-trainer', component: TrainerSelection, title: 'Choix du formateur' },
  {
    path: '',
    // Loaded once signed in: the shell and its pages stay out of the first download.
    loadComponent: () => import('./shell/shell').then((module) => module.Shell),
    canActivate: [requireSession],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./home/home').then((module) => module.Home),
        title: 'Accueil',
      },
      {
        path: 'requests/new',
        loadComponent: () => import('./requests/new-request').then((module) => module.NewRequest),
        title: 'Nouvelle demande',
      },
      {
        path: 'generations/:generationId',
        loadComponent: () =>
          import('./generations/generation-page/generation-page').then(
            (module) => module.GenerationPage,
          ),
        title: 'Résultat',
      },
      {
        // Out of the side menu: opened from the trainer's menu.
        path: 'preferences',
        loadComponent: () =>
          import('./preferences/trainer-preferences').then((module) => module.TrainerPreferences),
        title: 'Mes préférences',
      },
      {
        path: 'groups',
        loadComponent: () =>
          import('./learner-groups/group-list/group-list').then((module) => module.GroupList),
        title: 'Groupes',
      },
      {
        path: 'groups/new',
        loadComponent: () =>
          import('./learner-groups/group-profile-form/group-profile-form').then(
            (module) => module.GroupProfileForm,
          ),
        title: 'Nouveau groupe',
      },
      {
        path: 'groups/:groupId',
        loadComponent: () =>
          import('./learner-groups/group-profile-page/group-profile-page').then(
            (module) => module.GroupProfilePage,
          ),
        title: 'Profil de groupe',
      },
      {
        // « Supports de cours » for the trainer: the imported PDF (ADR-0005).
        path: 'reference-documents',
        loadComponent: () =>
          import('./reference-documents/reference-document-list/reference-document-list').then(
            (module) => module.ReferenceDocumentList,
          ),
        title: 'Supports de cours',
      },
      {
        path: 'reference-documents/import',
        loadComponent: () =>
          import('./reference-documents/reference-document-import/reference-document-import').then(
            (module) => module.ReferenceDocumentImport,
          ),
        title: 'Importer un PDF',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
