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
import { MatStepperHarness } from '@angular/material/stepper/testing';
import type {
  CreatedLessonPlan,
  CreatedTeachingMethod,
  LearnerGroup,
  TeachingMethodProposal,
  Trainer,
} from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../shared/dates';
import { NewRequest } from './new-request';

const API = 'http://localhost:3000';
const groupId = '3f1e2d4c-5b6a-4c7d-8e9f-0a1b2c3d4e5f';

const trainer = {
  trainings: ['DEV'],
  planPreferences: { dayLengthMin: 420, maxTheoryBlockMin: 45, breakEveryMin: 90 },
} as unknown as Trainer;
const groups = [
  { profile: { groupId, trainingCode: 'DEV', size: 12 }, endDate: '2027-03-01' },
  { profile: { groupId: 'other', trainingCode: 'NET', size: 8 }, endDate: '2027-04-01' },
] as unknown as LearnerGroup[];

const source = {
  kind: 'MATERIAL' as const,
  materialId: 'dev-loops',
  version: 1,
  sectionId: 'concept-while-loop',
};
const card: TeachingMethodProposal = {
  methodCode: 'PAIR_PROGRAMMING',
  title: 'La boucle while en binômes',
  justification: { text: 'Le concret aide.', sources: [source] },
  steps: [{ title: 'Pratique', durationMin: 30, instructions: 'Écrire une boucle.' }],
  materials: [],
  variant: 'Seul.',
  content: [{ title: 'La boucle while', text: '<script>alert(1)</script>', sources: [source] }],
};
const plan: CreatedLessonPlan = {
  generationId: 'g-2',
  proposal: {
    storyline: { context: 'Une épicerie passe à la caisse informatisée.', hooks: [] },
    days: [
      {
        day: 1,
        blocks: [
          {
            kind: 'THEORY',
            title: 'La boucle while',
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
};

describe('NewRequest', () => {
  let fixture: ComponentFixture<NewRequest>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideDates()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NewRequest);
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
    fixture.detectChanges();
    // Asked twice: by the training chips, and for the preferences of a plan.
    for (const request of http.match(`${API}/trainers/me`)) request.flush(trainer);
    http.expectOne(`${API}/learner-groups`).flush(groups);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  /** A button of the step shown: every step keeps its own « Suivant ». */
  const stepButton = async (text: RegExp) => {
    const stepper = await loader.getHarness(MatStepperHarness);
    const [step] = await stepper.getSteps({ selected: true });
    return step.getHarness(MatButtonHarness.with({ text }));
  };
  const next = async () => (await stepButton(/Suivant/)).click();
  /** The field whose label starts with this text. */
  const input = async (label: string) => {
    const field = await loader.getHarness(
      MatFormFieldHarness.with({ floatingLabelText: new RegExp(`^${label}`) }),
    );
    return (await field.getControl(MatInputHarness))!;
  };
  const chooseKind = async (label: string) => {
    const group = await loader.getHarness(
      MatButtonToggleGroupHarness.with({ selector: '[aria-label="Type de demande"]' }),
    );
    const [toggle] = await group.getToggles({ text: new RegExp(label) });
    await toggle.check();
    await next();
  };
  const groupSelect = () => element.querySelector<HTMLSelectElement>('select')!;
  /** Lets the generation resume after the answer, then renders. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  it('offers only the groups of the chosen training, the only training being chosen', () => {
    const options = Array.from(groupSelect().options).map((option) => option.textContent?.trim());

    expect(options).toEqual([
      'Sans groupe (version standard)',
      'Groupe de 12 apprenants, fin le 01/03/2027',
    ]);
  });

  it('goes no further than the context while the notion is blank', async () => {
    await chooseKind('Fiche méthode');
    await (await input('Notion')).setValue('   ');

    expect(await (await stepButton(/Suivant/)).isDisabled()).toBe(true);
  });

  it('asks for a teaching method, then shows the card with its text escaped', async () => {
    await chooseKind('Fiche méthode');
    await (await input('Notion')).setValue(' La boucle while ');
    await next();
    expect(element.querySelector('.summary')?.textContent).toContain('Fiche méthode');
    await (await stepButton(/Générer/)).click();

    const post = http.expectOne({ method: 'POST', url: `${API}/teaching-methods` });
    expect(post.request.body).toEqual({
      trainingCode: 'DEV',
      notion: 'La boucle while',
      durationMin: 30,
    });
    const created: CreatedTeachingMethod = {
      generationId: 'g-1',
      proposal: card,
      remainingErrors: [{ rule: 'SECTION_SOURCE_MISSING', location: { section: 1 } }],
    };
    post.flush(created);
    await settle();

    expect(element.querySelector('app-teaching-method-preview h2')?.textContent).toContain(
      'La boucle while en binômes',
    );
    expect(element.querySelector('app-teaching-method-preview script')).toBeNull();
    expect(element.textContent).toContain('<script>alert(1)</script>');
    expect(element.textContent).toContain('Aucune source n’est citée (section 1).');
  });

  it('asks for a plan with the settings of the preferences, then shows it with those applied', async () => {
    await chooseKind('Plan de cours');
    groupSelect().value = groupId;
    groupSelect().dispatchEvent(new Event('input'));
    await (await input('Notion')).setValue('La boucle while');
    const stepper = await loader.getHarness(MatStepperHarness);
    const [settingsStep] = await stepper.getSteps({ label: 'Paramètres' });
    // Prefilled, hence right, but not ticked before the trainer has seen it.
    expect(await settingsStep.isCompleted()).toBe(false);
    await next();
    expect(await (await input('Nombre de jours')).getValue()).toBe('1');
    expect(await (await input('Théorie totale')).getValue()).toBe('150');
    expect(element.querySelector('.constraints')?.textContent).toContain('Journée de 7 h');
    await (await loader.getHarness(MatSelectHarness)).clickOptions({ text: 'Quiz de validation' });
    await next();
    await (await stepButton(/Générer/)).click();

    const post = http.expectOne({ method: 'POST', url: `${API}/lesson-plans` });
    // No duration: the API takes those of the preferences.
    expect(post.request.body).toEqual({
      trainingCode: 'DEV',
      notion: 'La boucle while',
      groupId,
      dayCount: 1,
      theoryDurationMin: 150,
      imposedActivities: ['QUIZ'],
    });
    post.flush(plan);
    await settle();

    const preview = element.querySelector('app-lesson-plan-preview')!;
    expect(preview.querySelector('.settings')?.textContent).toContain('Quiz de validation');
    expect(preview.textContent).toContain('Jour 1 · 45 min');
    expect(preview.textContent).toContain(
      'Le total de théorie ne correspond pas à la durée demandée.',
    );
  });

  it('makes the prefilled theory follow the day count, until the trainer types their own', async () => {
    await chooseKind('Plan de cours');
    await (await input('Notion')).setValue('La boucle while');
    await next();
    await (await input('Nombre de jours')).setValue('2');

    expect(await (await input('Théorie totale')).getValue()).toBe('300');

    await (await input('Théorie totale')).setValue('200');
    await (await input('Nombre de jours')).setValue('3');

    expect(await (await input('Théorie totale')).getValue()).toBe('200');
  });

  it('lets the trainer edit the plan before validating it, then no more', async () => {
    await chooseKind('Plan de cours');
    await (await input('Notion')).setValue('La boucle while');
    await next();
    await next();
    await (await stepButton(/Générer/)).click();
    http.expectOne(`${API}/lesson-plans`).flush(plan);
    await settle();

    await (await loader.getHarness(MatButtonHarness.with({ text: /Retoucher/ }))).click();
    expect(element.querySelector('app-lesson-plan-preview')).toBeNull();
    await (await input('Durée du bloc 1')).setValue('150');
    await (await loader.getHarness(MatButtonHarness.with({ text: /Enregistrer/ }))).click();
    const put = http.expectOne({ method: 'PUT', url: `${API}/lesson-plans/g-2/content` });
    const edited = structuredClone(plan.proposal);
    edited.days[0].blocks[0].durationMin = 150;
    put.flush({ ...plan, proposal: edited, remainingErrors: [] });
    await settle();

    // Back to the preview of the edited plan, its errors computed again by the API.
    const preview = element.querySelector('app-lesson-plan-preview')!;
    expect(preview.textContent).toContain('Jour 1 · 2 h 30');
    expect(preview.querySelector('.alert')).toBeNull();

    await (await loader.getHarness(MatButtonHarness.with({ text: /Valider/ }))).click();
    http
      .expectOne(`${API}/generations/g-2/approve`)
      .flush({ generationId: 'g-2', status: 'APPROVED', validatedAt: '2026-12-11T10:00:00.000Z' });
    await settle();

    expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: /Retoucher/ }))).toHaveLength(
      0,
    );
  });

  it('sends the durations changed for this request, the theory fitting in the days', async () => {
    await chooseKind('Plan de cours');
    await (await input('Notion')).setValue('La boucle while');
    await next();
    await (await stepButton(/Modifier pour cette demande/)).click();
    expect(await (await input('Durée de la journée')).getValue()).toBe('420');
    await (await input('Durée de la journée')).setValue('120');
    const theory = await input('Théorie totale');
    await theory.blur();

    expect(element.textContent).toContain('au plus 2 h sur 1 jour(s)');
    expect(await (await stepButton(/Suivant/)).isDisabled()).toBe(true);

    await theory.setValue('90');
    await (await input('Bloc de théorie')).setValue('45');
    await next();
    await (await stepButton(/Générer/)).click();
    const post = http.expectOne({ method: 'POST', url: `${API}/lesson-plans` });
    expect(post.request.body).toMatchObject({
      theoryDurationMin: 90,
      dayLengthMin: 120,
      maxTheoryBlockMin: 45,
      breakEveryMin: 90,
    });
    post.flush(
      { statusCode: 429, errorCode: 'GENERATION_IN_PROGRESS' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('déjà en cours');
    expect(element.querySelector('app-lesson-plan-preview')).toBeNull();
  });
});
