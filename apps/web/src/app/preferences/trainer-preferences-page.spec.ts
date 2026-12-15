import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import type { Trainer } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TrainerPreferencesPage } from './trainer-preferences-page';

const API = 'http://localhost:3000';

const trainer: Trainer = {
  trainerId: '7a2d4c1e-3b5f-4a6d-8e9c-1f2a3b4c5d6e',
  displayName: 'Formateur Démo',
  trainings: ['DEV'],
  planPreferences: { dayLengthMin: 420, maxTheoryBlockMin: 45, breakEveryMin: 90 },
  methodComfort: [{ methodCode: 'LIVE_CODING', level: 'COMFORTABLE' }],
  excludedMethods: [],
};
const catalogue = [
  { code: 'LIVE_CODING', name: 'Live coding' },
  { code: 'QUIZ', name: 'Quiz de rappel' },
];

describe('TrainerPreferencesPage', () => {
  let fixture: ComponentFixture<TrainerPreferencesPage>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TrainerPreferencesPage);
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
    fixture.detectChanges();
    http.expectOne(`${API}/trainers/me`).flush(trainer);
    http.expectOne(`${API}/teaching-methods`).flush(catalogue);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const saveButton = () => loader.getHarness(MatButtonHarness.with({ text: /Enregistrer/ }));
  /** The number field whose label starts with this text. */
  const input = async (label: string) => {
    const field = await loader.getHarness(
      MatFormFieldHarness.with({ floatingLabelText: new RegExp(`^${label}`) }),
    );
    return (await field.getControl(MatInputHarness))!;
  };
  /** The toggles of a method's line, found by its accessible name. */
  const choicesOf = (name: string) =>
    loader.getHarness(
      MatButtonToggleGroupHarness.with({ selector: `[aria-label="Aisance : ${name}"]` }),
    );
  const choose = async (name: string, label: string) => {
    const [toggle] = await (await choicesOf(name)).getToggles({ text: label });
    await toggle.check();
  };

  it('shows the saved durations and a line per method, and saves nothing unchanged', async () => {
    expect(await (await input('Durée de la journée')).getValue()).toBe('420');
    expect(element.textContent).toContain('7 h');
    const [checked] = await (await choicesOf('Live coding')).getToggles({ checked: true });
    expect(await checked.getText()).toBe('À l’aise');
    expect(element.textContent).toContain('Non renseigné');
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });

  it('refuses a theory block longer than the day', async () => {
    const block = await input('Bloc de théorie maximal');
    await block.setValue('450');
    await block.blur();

    expect(element.querySelector('mat-error')?.textContent).toContain('au plus la journée (7 h)');
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });

  it('offers a reason only for an excluded method', async () => {
    expect(await loader.getAllHarnesses(MatSelectHarness)).toHaveLength(0);

    await choose('Quiz de rappel', 'Exclue');

    expect(await loader.getAllHarnesses(MatSelectHarness)).toHaveLength(1);
  });

  it('saves every preference at once and says so', async () => {
    await (await input('Pause au moins toutes les')).setValue('75');
    await choose('Quiz de rappel', 'Exclue');
    await (await loader.getHarness(MatSelectHarness)).clickOptions({ text: 'Trop longue' });
    await choose('Live coding', 'À découvrir');
    await (await saveButton()).click();

    const request = http.expectOne(`${API}/trainers/me/preferences`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      planPreferences: { dayLengthMin: 420, maxTheoryBlockMin: 45, breakEveryMin: 75 },
      methodComfort: [{ methodCode: 'LIVE_CODING', level: 'TO_DISCOVER' }],
      excludedMethods: [{ methodCode: 'QUIZ', reason: 'TOO_LONG' }],
    });

    request.flush({
      ...trainer,
      ...(request.request.body as Pick<
        Trainer,
        'planPreferences' | 'methodComfort' | 'excludedMethods'
      >),
    });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    const overlay = TestbedHarnessEnvironment.documentRootLoader(fixture);
    expect(await (await overlay.getHarness(MatSnackBarHarness)).getMessage()).toBe(
      'Préférences enregistrées.',
    );
    // Saved: the form starts again from the new profile, unchanged.
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });
});
