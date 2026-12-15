import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PageTitle } from '../page-title';
import { TrainerSession } from '../session/trainer-session';
import { Shell } from './shell';

const API = 'http://localhost:3000';

@Component({ template: '<p>page</p>' })
class Page {}

describe('Shell', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let element: HTMLElement;
  let loader: HarnessLoader;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'select-trainer', component: Page, title: 'Choix du formateur' },
          {
            path: '',
            component: Shell,
            children: [
              { path: 'requests/new', component: Page, title: 'Nouvelle demande' },
              { path: 'groups', component: Page, title: 'Groupes' },
              { path: 'groups/new', component: Page, title: 'Nouveau groupe' },
            ],
          },
        ]),
        { provide: TitleStrategy, useExisting: PageTitle },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The signed-in trainer, as the session guard leaves it.
    const restored = TestBed.inject(TrainerSession).restore();
    http
      .expectOne(`${API}/session`)
      .flush({ trainerId: '3f1e2d4c-5b6a-4c7d-8e9f-0a1b2c3d4e5f', displayName: 'Alice Martin' });
    await restored;

    harness = await RouterTestingHarness.create('/requests/new');
    element = harness.routeNativeElement!.closest('app-shell')!;
    loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  });

  afterEach(() => http.verify());

  const navEntries = () =>
    Array.from(element.querySelectorAll<HTMLAnchorElement>('mat-nav-list a')).map((entry) => ({
      label: entry.textContent?.trim(),
      href: entry.getAttribute('href'),
      disabled: entry.getAttribute('aria-disabled') === 'true',
    }));

  it('lists every entry of the menu, each opening its screen', () => {
    expect(navEntries()).toEqual([
      { label: 'Accueil', href: '/', disabled: false },
      { label: 'Nouvelle demande', href: '/requests/new', disabled: false },
      { label: 'Groupes', href: '/groups', disabled: false },
      { label: 'Documents de référence', href: '/reference-documents', disabled: false },
    ]);
  });

  it('names the page shown in the toolbar and the browser tab', async () => {
    expect(element.querySelector('mat-toolbar h1')?.textContent?.trim()).toBe('Nouvelle demande');
    expect(TestBed.inject(Title).getTitle()).toBe('Tandem · Nouvelle demande');

    await harness.navigateByUrl('/groups/new');

    expect(element.querySelector('mat-toolbar h1')?.textContent?.trim()).toBe('Nouveau groupe');
    expect(TestBed.inject(Title).getTitle()).toBe('Tandem · Nouveau groupe');
  });

  it('marks the entry of the page shown as active', async () => {
    // routerLinkActive updates after the navigation ends: one more render.
    await harness.fixture.whenStable();
    const active = element.querySelector('mat-nav-list a.mdc-list-item--activated');

    expect(active?.textContent?.trim()).toBe('Nouvelle demande');
  });

  it('keeps « Groupes » active on the pages under it', async () => {
    await harness.navigateByUrl('/groups/new');
    await harness.fixture.whenStable();
    const active = element.querySelector('mat-nav-list a.mdc-list-item--activated');

    expect(active?.textContent?.trim()).toBe('Groupes');
  });

  it('shows the trainer in the account menu, with a link to their preferences', async () => {
    const menu = await loader.getHarness(MatMenuHarness);
    await menu.open();
    const items = await menu.getItems();

    expect(document.querySelector('.menu-header')?.textContent?.trim()).toBe('Alice Martin');
    expect(await Promise.all(items.map((item) => item.getText()))).toEqual([
      'Mes préférences',
      'Changer de formateur',
    ]);
    expect(document.querySelector('.mat-mdc-menu-content a')?.getAttribute('href')).toBe(
      '/preferences',
    );
  });

  it('closes the session and goes back to the trainer selection', async () => {
    const menu = await loader.getHarness(MatMenuHarness);
    await menu.clickItem({ text: 'Changer de formateur' });
    http.expectOne({ method: 'DELETE', url: `${API}/session` }).flush(null);
    // Lets `switchTrainer` resume after the answer, then navigate.
    await new Promise((resolve) => setTimeout(resolve));
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/select-trainer');
  });

  it('closes the confirmations of its pages by themselves after 5 s', () => {
    // The snack bar a page gets: the shell's, with the options set out of app.config.
    const snackBar = harness.routeDebugElement!.injector.get(MatSnackBar);

    const confirmation = snackBar.open('Profil enregistré.', 'OK');

    expect(confirmation.containerInstance.snackBarConfig.duration).toBe(5000);
    confirmation.dismiss();
  });
});
