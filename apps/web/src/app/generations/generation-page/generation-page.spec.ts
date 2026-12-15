import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatTabGroupHarness } from '@angular/material/tabs/testing';
import type { GenerationDetail } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../../shared/dates';
import { GenerationPage } from './generation-page';

const API = 'http://localhost:3000';
const methodId = '0b6f2c1a-3d4e-4f5a-8b9c-1d2e3f4a5b6c';
const planId = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const groupId = '3f1e2d4c-5b6a-4c7d-8e9f-0a1b2c3d4e5f';
const source = { kind: 'MATERIAL' as const, materialId: 'dev-loops', version: 1, sectionId: 'for' };

const teachingMethod: GenerationDetail = {
  generationId: methodId,
  kind: 'TEACHING_METHOD',
  status: 'PENDING_VALIDATION',
  trainingCode: 'DEV',
  notion: 'La boucle while',
  groupId: null,
  createdAt: '2026-12-10T09:00:00.000Z',
  validatedAt: null,
  changes: { materials: [], profile: null },
  teachingMethod: {
    generationId: methodId,
    proposal: {
      methodCode: 'PAIR_PROGRAMMING',
      title: 'La boucle while en binômes',
      justification: { text: 'Le concret aide.', sources: [source] },
      steps: [{ title: 'Pratique', durationMin: 30, instructions: 'Écrire une boucle.' }],
      materials: [],
      variant: 'Seul.',
      content: [{ title: 'La boucle while', text: '<script>alert(1)</script>', sources: [] }],
    },
    remainingErrors: [{ rule: 'SECTION_SOURCE_MISSING', location: { section: 1 } }],
  },
};
const lessonPlan: GenerationDetail = {
  generationId: planId,
  kind: 'LESSON_PLAN',
  status: 'PENDING_VALIDATION',
  trainingCode: 'DEV',
  notion: 'La boucle for',
  groupId,
  createdAt: '2026-12-10T09:00:00.000Z',
  validatedAt: null,
  changes: { materials: [], profile: null },
  lessonPlan: {
    generationId: planId,
    proposal: {
      storyline: { context: 'Une épicerie.', hooks: [] },
      days: [
        {
          day: 1,
          blocks: [
            {
              kind: 'THEORY',
              title: 'La boucle for',
              durationMin: 45,
              notions: [],
              sources: [source],
            },
          ],
        },
      ],
    },
    settings: {
      dayCount: 1,
      theoryDurationMin: 150,
      dayLengthMin: 420,
      maxTheoryBlockMin: 45,
      breakEveryMin: 90,
      imposedActivities: ['QUIZ'],
    },
    remainingErrors: [{ rule: 'THEORY_TOTAL', location: {} }],
  },
};
const group = { profile: { groupId, trainingCode: 'DEV', size: 12 }, endDate: '2027-03-01' };

describe('GenerationPage', () => {
  let fixture: ComponentFixture<GenerationPage>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideDates()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GenerationPage);
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
  });

  afterEach(() => http.verify());

  /** Lets an answer resume what waited for it, then renders. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  /** Opens the page of a generation, as its route does, with the API's answer. */
  const open = async (detail: GenerationDetail) => {
    fixture.componentRef.setInput('generationId', detail.generationId);
    fixture.detectChanges();
    http.expectOne(`${API}/generations/${detail.generationId}`).flush(detail);
    // The group is asked for once the generation is in: answered before waiting for the page,
    // which stays busy while it loads.
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    if (detail.groupId !== null) {
      http.expectOne(`${API}/learner-groups/${detail.groupId}`).flush(group);
    }
    await settle();
  };
  const buttons = (text: RegExp) => loader.getAllHarnesses(MatButtonHarness.with({ text }));
  const button = (text: RegExp) => loader.getHarness(MatButtonHarness.with({ text }));
  const openTab = async (label: string) => {
    await (await loader.getHarness(MatTabGroupHarness)).selectTab({ label });
  };
  const input = async (label: string) => {
    const field = await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
    return (await field.getControl(MatInputHarness))!;
  };

  it('shows a teaching method read again, its text escaped, and nothing to edit', async () => {
    await open(teachingMethod);

    expect(element.querySelector('h2.page-title')?.textContent).toBe('La boucle while');
    expect(element.querySelector('.page-header')?.textContent).toContain(
      'Fiche méthode · DEV · Sans groupe (version standard) · créée le 10/12/2026',
    );
    expect(element.querySelector('app-teaching-method-preview h2')?.textContent).toContain(
      'La boucle while en binômes',
    );
    await openTab('Matière');
    expect(element.querySelector('app-teaching-method-preview script')).toBeNull();
    expect(element.textContent).toContain('<script>alert(1)</script>');
    expect(element.textContent).toContain('Aucune source n’est citée (section 1).');
    expect(await buttons(/Retoucher/)).toHaveLength(0);
    expect(await buttons(/Valider/)).toHaveLength(1);
  });

  const exercise = {
    competencyCode: 'DEV-LOOPS',
    statement: 'Déclarez `prixHt` à 20.',
    solution: '<b>for</b>',
    solutionStatus: 'TO_VERIFY' as const,
  };
  /** A card asked with exercises, both solutions to verify, opened on its exercises. */
  const openCardWithExercises = async () => {
    await open({
      ...teachingMethod,
      teachingMethod: {
        ...teachingMethod.teachingMethod,
        proposal: {
          ...teachingMethod.teachingMethod.proposal,
          exercises: [
            { ...exercise, targetLevel: 0 },
            { ...exercise, bonus: true },
          ],
        },
      },
    });
    await openTab('Exercices · 2');
  };
  const solutionBoxes = () =>
    loader.getAllHarnesses(MatCheckboxHarness.with({ label: 'Corrigé vérifié' }));
  const solutionUrl = (exerciseNumber: number) =>
    `${API}/generations/${teachingMethod.generationId}/exercises/${exerciseNumber}/solution-status`;

  it('shows the exercises of a card, their code, each solution to verify, and their rule', async () => {
    await openCardWithExercises();

    const titles = Array.from(element.querySelectorAll('.exercise h4')).map((h4) => h4.textContent);
    expect(titles).toEqual(['Niveau 0 · DEV-LOOPS', 'Bonus · DEV-LOOPS']);
    expect(element.querySelector('.exercise p code')?.textContent).toBe('prixHt');
    expect(element.querySelector('.exercise pre code')?.textContent).toBe('<b>for</b>');
    expect(element.querySelector('.exercise b')).toBeNull();
    expect(element.querySelectorAll('.solution--to-verify')).toHaveLength(2);
    expect(element.textContent).toContain('Un exercice par niveau, de 0 à 3, et un bonus');
    expect(element.textContent).toContain(
      'Ces exercices ne sont pas compris dans la durée de la séance.',
    );
  });

  it('waits for every solution to be checked before the validation', async () => {
    await openCardWithExercises();
    const validate = await button(/Valider/);
    expect(await validate.isDisabled()).toBe(true);
    expect(element.querySelector('.review')?.textContent).toContain('2 à vérifier');

    const [first, second] = await solutionBoxes();
    await first.check();
    const put = http.expectOne({ method: 'PUT', url: solutionUrl(1) });
    expect(put.request.body).toEqual({ solutionStatus: 'VERIFIED' });
    put.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(await first.isChecked()).toBe(true);
    expect(element.querySelectorAll('.solution--to-verify')).toHaveLength(1);
    expect(await validate.isDisabled()).toBe(true);

    await second.check();
    http.expectOne(solutionUrl(2)).flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(await validate.isDisabled()).toBe(false);

    await first.uncheck();
    expect(http.expectOne(solutionUrl(1)).request.body).toEqual({ solutionStatus: 'TO_VERIFY' });
  });

  it('keeps the solution to verify when the API refuses the check', async () => {
    await openCardWithExercises();

    const [first] = await solutionBoxes();
    await first.check();
    http
      .expectOne(solutionUrl(1))
      .flush(
        { statusCode: 409, errorCode: 'GENERATION_NOT_PENDING' },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('déjà été validée');
    expect(element.querySelectorAll('.solution--to-verify')).toHaveLength(2);
    expect(await first.isChecked()).toBe(false);
  });

  it('checks no exercise rule on a card asked without exercises', async () => {
    await open(teachingMethod);

    expect(element.querySelector('.exercise')).toBeNull();
    expect(element.textContent).not.toContain('Un exercice par niveau');
  });

  it('lets the trainer edit a plan, then validate it, then no more edit', async () => {
    await open(lessonPlan);
    expect(element.querySelector('.page-header')?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Plan de cours · DEV · Groupe de 12 apprenants, fin le 01/03/2027 · 1 jour(s) · 2 h 30 de théorie',
    );
    expect(element.querySelector('app-lesson-plan-preview .rules')?.textContent).toContain(
      'Activités imposées : Quiz de validation',
    );

    await (await button(/Retoucher/)).click();
    expect(element.querySelector('app-lesson-plan-preview')).toBeNull();
    await (await input('Durée du bloc 1')).setValue('150');
    await (await button(/Enregistrer/)).click();
    const put = http.expectOne({ method: 'PUT', url: `${API}/lesson-plans/${planId}/content` });
    if (lessonPlan.kind !== 'LESSON_PLAN') throw new Error('a plan');
    const edited = structuredClone(lessonPlan.lessonPlan.proposal);
    edited.days[0].blocks[0].durationMin = 150;
    put.flush({ ...lessonPlan.lessonPlan, proposal: edited, remainingErrors: [] });
    await settle();

    // Back to the preview of the edited plan, its errors computed again by the API.
    const preview = element.querySelector('app-lesson-plan-preview')!;
    expect(preview.textContent).toContain('Jour 1 · 2 h 30');
    expect(preview.querySelector('.alert')).toBeNull();

    await (await button(/Valider/)).click();
    http
      .expectOne(`${API}/generations/${planId}/approve`)
      .flush({ generationId: planId, status: 'APPROVED', validatedAt: '2026-12-11T10:00:00.000Z' });
    await settle();

    expect(await buttons(/Retoucher|Valider/)).toHaveLength(0);
  });

  it('shows a plan approved before as such, after a reload', async () => {
    await open({ ...lessonPlan, status: 'APPROVED', validatedAt: '2026-12-11T10:00:00.000Z' });

    expect(element.querySelector('.status')?.textContent).toContain('Validée le 11/12/2026');
    expect(await buttons(/Valider|Retoucher/)).toHaveLength(0);
  });

  it('says nothing changed when nothing did', async () => {
    await open(teachingMethod);

    expect(element.querySelector('.alert--warning')).toBeNull();
  });

  it('says what changed since the plan, with the versions', async () => {
    await open({
      ...lessonPlan,
      changes: {
        materials: [
          { materialId: 'dev-loops', title: 'Les boucles', citedVersion: 2, currentVersion: 3 },
        ],
        profile: { citedVersion: 1, currentVersion: 4 },
      },
    });

    const banner = element.querySelector('.alert--warning')!;
    expect(banner.querySelector('h3')?.textContent?.trim()).toBe('Ce qui a changé depuis ce plan');
    expect(Array.from(banner.querySelectorAll('li')).map((line) => line.textContent)).toEqual([
      'Support « Les boucles » : construit sur la v2, support en v3.',
      'Profil du groupe : construit sur la v1, profil en v4.',
    ]);
  });

  it('says a generation not found is not found, whoever it belongs to', async () => {
    fixture.componentRef.setInput('generationId', planId);
    fixture.detectChanges();
    http
      .expectOne(`${API}/generations/${planId}`)
      .flush({ statusCode: 404 }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Cette génération est introuvable.',
    );
  });
});
