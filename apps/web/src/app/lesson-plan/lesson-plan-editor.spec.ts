import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import type { CreatedLessonPlan, LessonPlanProposal } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LessonPlanEditor } from './lesson-plan-editor';

const API = 'http://localhost:3000';
const generationId = '0b6f2c1a-3d4e-4f5a-8b9c-1d2e3f4a5b6c';
const source = { kind: 'MATERIAL' as const, materialId: 'dev-loops', version: 1, sectionId: 'for' };
const plan: LessonPlanProposal = {
  storyline: { context: 'Une épicerie.', hooks: [{ day: 1, sequence: 1, text: 'La caisse.' }] },
  days: [
    {
      day: 1,
      blocks: [
        {
          kind: 'THEORY',
          title: 'La boucle for',
          durationMin: 45,
          notions: ['for'],
          sources: [source],
        },
        { kind: 'PRACTICE', title: 'Exercice', durationMin: 30 },
      ],
    },
  ],
};

describe('LessonPlanEditor', () => {
  let fixture: ComponentFixture<LessonPlanEditor>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;
  let saved: CreatedLessonPlan[];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LessonPlanEditor);
    fixture.componentRef.setInput('generationId', generationId);
    fixture.componentRef.setInput('plan', plan);
    saved = [];
    fixture.componentInstance.saved.subscribe((result) => saved.push(result));
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const input = async (label: string) => {
    const field = await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
    return (await field.getControl(MatInputHarness))!;
  };
  const saveButton = () => loader.getHarness(MatButtonHarness.with({ text: /Enregistrer/ }));
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  it('shows the texts and durations of the plan, and saves nothing unchanged', async () => {
    expect(await (await input('Fil conducteur')).getValue()).toBe('Une épicerie.');
    expect(await (await input('Rappel du fil conducteur')).getValue()).toBe('La caisse.');
    expect(await (await input('Titre du bloc 1')).getValue()).toBe('La boucle for');
    expect(await (await input('Durée du bloc 2')).getValue()).toBe('30');
    expect(element.querySelector('tbody td')?.textContent).toBe('Théorie');
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });

  it('refuses an empty title', async () => {
    const title = await input('Titre du bloc 2');
    await title.setValue('  ');
    await title.blur();

    expect(element.textContent).toContain('Un titre ne peut pas être vide.');
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });

  it('sends the plan with the edits, its frame unchanged, and hands over the answer', async () => {
    await (await input('Fil conducteur')).setValue('Une boulangerie.');
    await (await input('Durée du bloc 1')).setValue('60');
    await (await saveButton()).click();

    const request = http.expectOne({
      method: 'PUT',
      url: `${API}/lesson-plans/${generationId}/content`,
    });
    const expected = structuredClone(plan);
    expected.storyline.context = 'Une boulangerie.';
    expected.days[0].blocks[0].durationMin = 60;
    expect(request.request.body).toEqual(expected);
    const answer: CreatedLessonPlan = {
      generationId,
      proposal: expected,
      settings: {
        dayCount: 1,
        theoryDurationMin: 45,
        dayLengthMin: 420,
        maxTheoryBlockMin: 45,
        breakEveryMin: 90,
        imposedActivities: [],
      },
      remainingErrors: [{ rule: 'THEORY_BLOCK_TOO_LONG', location: { day: 1, block: 1 } }],
    };
    request.flush(answer);
    await settle();

    expect(saved).toEqual([answer]);
  });

  it('shows why an edit is refused', async () => {
    await (await input('Titre du bloc 1')).setValue('Boucle for');
    await (await saveButton()).click();
    http
      .expectOne(`${API}/lesson-plans/${generationId}/content`)
      .flush(
        { statusCode: 409, errorCode: 'GENERATION_NOT_PENDING' },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('déjà été validée');
    expect(saved).toEqual([]);
  });
});
