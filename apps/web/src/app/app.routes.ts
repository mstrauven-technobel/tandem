import type { Routes } from '@angular/router';
import { requireSession } from './session/require-session';

// Each `title` is the page name, shown in the toolbar and the browser tab (PageTitle).
export const routes: Routes = [
  {
    path: 'select-trainer',
    // On demand too: its Material card and buttons stay out of the first download (budget).
    loadComponent: () =>
      import('./trainer-selection/trainer-selection-page').then(
        (module) => module.TrainerSelectionPage,
      ),
    title: 'Choix du formateur',
  },
  {
    path: '',
    // Loaded once signed in: the shell and its pages stay out of the first download.
    loadComponent: () => import('./shell/shell').then((module) => module.Shell),
    canActivate: [requireSession],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./home/home-page').then((module) => module.HomePage),
        title: 'Accueil',
      },
      {
        path: 'requests/new',
        loadComponent: () =>
          import('./requests/new-request-page/new-request-page').then(
            (module) => module.NewRequestPage,
          ),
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
          import('./preferences/trainer-preferences-page').then(
            (module) => module.TrainerPreferencesPage,
          ),
        title: 'Mes préférences',
      },
      {
        path: 'groups',
        loadComponent: () =>
          import('./learner-groups/group-list-page/group-list-page').then(
            (module) => module.GroupListPage,
          ),
        title: 'Groupes',
      },
      {
        path: 'groups/new',
        loadComponent: () =>
          import('./learner-groups/new-group-page/new-group-page').then(
            (module) => module.NewGroupPage,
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
        // « Documents de référence », as in the code: the imported PDF (ADR-0005, ADR-0017 revised).
        path: 'reference-documents',
        loadComponent: () =>
          import('./reference-documents/reference-document-list-page/reference-document-list-page').then(
            (module) => module.ReferenceDocumentListPage,
          ),
        title: 'Documents de référence',
      },
      {
        path: 'reference-documents/import',
        loadComponent: () =>
          import('./reference-documents/reference-document-import-page/reference-document-import-page').then(
            (module) => module.ReferenceDocumentImportPage,
          ),
        title: 'Importer un PDF',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
