import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { TrainerIdentity } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { requireSession } from '../session/require-session';
import { TrainerSelectionPage } from './trainer-selection-page';

const API = 'http://localhost:3000';
const trainers: TrainerIdentity[] = [
  { trainerId: '7a2d4c1e-3b5f-4a6d-8e9c-1f2a3b4c5d6e', displayName: 'Alice Formatrice' },
  { trainerId: '0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', displayName: 'Bruno Formateur' },
];

/** Lets the router start the navigation, and its guard send its request. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

@Component({ template: '<p>home</p>' })
class FakeHome {}

describe('TrainerSelectionPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'select-trainer', component: TrainerSelectionPage },
          { path: '', component: FakeHome, canActivate: [requireSession] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  const buttons = (): HTMLButtonElement[] =>
    Array.from((harness.routeNativeElement as HTMLElement).querySelectorAll('button'));

  it('sends a visitor without session to the trainer selection', async () => {
    const navigation = harness.navigateByUrl('/');
    await nextTask();
    http.expectOne(`${API}/session`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await navigation;
    http.expectOne(`${API}/session/trainers`).flush(trainers);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/select-trainer');
    expect(buttons().map((button) => button.textContent?.trim())).toEqual([
      'Alice Formatrice',
      'Bruno Formateur',
    ]);
  });

  it('opens a session for the chosen trainer, then goes home', async () => {
    await harness.navigateByUrl('/select-trainer');
    http.expectOne(`${API}/session/trainers`).flush(trainers);
    await harness.fixture.whenStable();

    buttons()[1]?.click();
    http
      .expectOne({ method: 'POST', url: `${API}/session` })
      .flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    http.expectOne({ method: 'GET', url: `${API}/session` }).flush(trainers[1]);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/');
    expect(harness.routeNativeElement?.textContent).toContain('home');
  });

  it('sends a visitor to the selection when the API is down, and says so there', async () => {
    const navigation = harness.navigateByUrl('/');
    await nextTask();
    http.expectOne(`${API}/session`).error(new ProgressEvent('error'));
    await navigation;
    http.expectOne(`${API}/session/trainers`).error(new ProgressEvent('error'));
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/select-trainer');
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain(
      "L'API ne répond pas",
    );
  });

  it('says so when the API does not answer', async () => {
    await harness.navigateByUrl('/select-trainer');
    http.expectOne(`${API}/session/trainers`).error(new ProgressEvent('error'));
    await harness.fixture.whenStable();

    expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain(
      "L'API ne répond pas",
    );
  });
});
