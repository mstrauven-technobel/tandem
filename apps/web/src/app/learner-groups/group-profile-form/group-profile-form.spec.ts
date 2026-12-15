import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatExpansionPanelHarness } from '@angular/material/expansion/testing';
import { MatRadioGroupHarness } from '@angular/material/radio/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatStepperHarness } from '@angular/material/stepper/testing';
import type { Competency, GroupPersona } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../../shared/dates';
import { GroupProfileForm } from './group-profile-form';

const API = 'http://localhost:3000';

const persona: GroupPersona = {
  id: 'upskilling',
  name: 'Renforcement',
  summary: 'Vient apprendre une technologie précise.',
  experience: [
    { range: '0-2', share: 30 },
    { range: '3-5', share: 30 },
    { range: '6-10', share: 25 },
    { range: '11+', share: 15 },
  ],
  backgrounds: [
    { sector: 'IT', share: 80 },
    { sector: 'OTHER', share: 20 },
  ],
  levels: {
    target: { '0': 60, '1': 30, '2': 10, '3': 0 },
    prerequisites: { '0': 0, '1': 10, '2': 40, '3': 50 },
  },
};

const competency = (code: string, prerequisites: string[] = []): Competency => ({
  code,
  trainingCode: 'DEV',
  label: `Label of ${code}`,
  levelDescriptions: ['0', '1', '2', '3'],
  prerequisites,
});
const framework = [competency('DEV-LOOPS', ['DEV-VARIABLES']), competency('DEV-VARIABLES')];

describe('GroupProfileForm', () => {
  let fixture: ComponentFixture<GroupProfileForm>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideDates()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GroupProfileForm);
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
    // A synchronous render: `whenStable()` would wait for the resources' requests, still open.
    fixture.detectChanges();
    http.expectOne(`${API}/trainers/me`).flush({ trainings: ['DEV'] });
    http.expectOne(`${API}/group-personas`).flush([persona]);
    // The only training is chosen: its framework is asked for.
    fixture.detectChanges();
    http.expectOne(`${API}/competencies?trainingCode=DEV`).flush(framework);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const targets = () => loader.getHarness(MatSelectHarness);
  /** The button of the step shown: every step keeps its own « Suivant ». */
  const stepButton = async (text: string) => {
    const stepper = await loader.getHarness(MatStepperHarness);
    const [step] = await stepper.getSteps({ selected: true });
    return step.getHarness(MatButtonHarness.with({ text }));
  };
  /** What each folded section of step 2 says, by its title. */
  const headers = async () => {
    const panels = await loader.getAllHarnesses(MatExpansionPanelHarness);
    const entries = await Promise.all(
      panels.map(async (panel) => [await panel.getTitle(), (await panel.getDescription())?.trim()]),
    );
    return Object.fromEntries(entries) as Record<string, string>;
  };
  /** Step 1 for a group of 12 targeting DEV-LOOPS, ending on 31/03/2027, then « Suivant ». */
  const describeGroup = async (personaName = 'Renforcement') => {
    const date = element.querySelector<HTMLInputElement>('input[type="date"]')!;
    date.value = '2027-03-31';
    date.dispatchEvent(new Event('input'));
    await (await targets()).clickOptions({ text: 'Label of DEV-LOOPS' });
    await (
      await loader.getHarness(MatRadioGroupHarness)
    ).checkRadioButton({
      label: new RegExp(`^${personaName}`),
    });
    await (await stepButton('Suivant')).click();
  };
  const chooseParticipation = async (label: string) => {
    const group = await loader.getHarness(MatButtonToggleGroupHarness);
    const [toggle] = await group.getToggles({ text: label });
    await toggle.check();
  };

  it('offers the framework of the only training in a multiple select', async () => {
    const select = await targets();
    await select.open();
    const labels = await Promise.all((await select.getOptions()).map((option) => option.getText()));

    expect(await select.isMultiple()).toBe(true);
    expect(labels).toEqual(['Label of DEV-LOOPS', 'Label of DEV-VARIABLES']);
  });

  it('shows the first ticked competency and how many others', async () => {
    const select = await targets();
    // One filter, every matching option: both competencies.
    await select.clickOptions({ text: /^Label of DEV-/ });

    expect(await select.getValueText()).toBe('Label of DEV-LOOPS (+1 autres)');
  });

  it('offers each persona as a card, and starting from scratch', async () => {
    const group = await loader.getHarness(MatRadioGroupHarness);
    const labels = await Promise.all(
      (await group.getRadioButtons()).map((button) => button.getLabelText()),
    );

    // Name, then summary: two blocks of the same label.
    expect(labels).toEqual([
      expect.stringMatching(/^Renforcement\s*Vient apprendre une technologie précise\.$/),
      expect.stringMatching(/^Partir de zéro\s*Aucune valeur préremplie/),
    ]);
  });

  it('opens step 2 only once the group is described', async () => {
    expect(await (await stepButton('Suivant')).isDisabled()).toBe(true);

    await describeGroup();

    expect(
      await (await loader.getHarness(MatStepperHarness)).getSteps({ selected: true }),
    ).toHaveLength(1);
    expect(Object.keys(await headers())).toContain('Secteurs d’origine');
  });

  it('sums up the prefilled sections, and asks for the participation', async () => {
    await describeGroup();

    expect(await headers()).toEqual({
      'Taille et participation': 'Participation à choisir',
      'Secteurs d’origine': 'Informatique 10 · Autres 2',
      'Expérience professionnelle': '0 à 2 ans 4 · 3 à 5 ans 3 · 6 à 10 ans 3 · 11 ans et plus 2',
      Compétences: 'Label of DEV-LOOPS (visée) · Label of DEV-VARIABLES (prérequis)',
      'Soft skills': 'Aucune : à saisir si vous les connaissez',
      'Sources du profil': 'Formateur',
    });
    expect(await (await stepButton('Suivant')).isDisabled()).toBe(true);
  });

  it('starting from scratch leaves the counts to enter', async () => {
    await describeGroup('Partir de zéro');

    const sections = await headers();
    expect(sections['Secteurs d’origine']).toBe('Total 0 / 12');
    expect(sections['Compétences']).toBe('Le total de chaque compétence doit faire 12');
  });

  it('creates the group from the trainer’s input, without the persona', async () => {
    await describeGroup();
    await chooseParticipation('Moyenne');
    await (await stepButton('Suivant')).click();

    const text = element.textContent?.replace(/\s+/g, ' ');
    expect(text).toContain('DEV · 31/03/2027');
    expect(text).toContain('Conservé jusqu’au 30/06/2027');

    await (await stepButton('Créer le groupe')).click();
    const request = http.expectOne(`${API}/learner-groups`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      description: {
        trainingCode: 'DEV',
        size: 12,
        backgrounds: [
          { sector: 'IT', count: 10 },
          { sector: 'OTHER', count: 2 },
        ],
        experience: [
          { range: '0-2', count: 4 },
          { range: '3-5', count: 3 },
          { range: '6-10', count: 3 },
          { range: '11+', count: 2 },
        ],
        competencies: [
          { code: 'DEV-LOOPS', levels: { '0': 7, '1': 4, '2': 1, '3': 0, unknown: 0 } },
          { code: 'DEV-VARIABLES', levels: { '0': 0, '1': 1, '2': 5, '3': 6, unknown: 0 } },
        ],
        softSkills: [],
        participation: 'MEDIUM',
      },
      endDate: '2027-03-31',
    });
    // ADR-0003: the persona's name and summary never enter the saved profile.
    const body = JSON.stringify(request.request.body);
    expect(body).not.toContain(persona.name);
    expect(body).not.toContain(persona.summary);
    expect(body).not.toContain(persona.id);

    request.flush({ profile: { size: 12, version: 1 }, endDate: '2027-03-31' });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(element.querySelector('[role="status"]')?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Groupe créé : 12 apprenants, fin de session le 31/03/2027.',
    );
    expect(await (await stepButton('Créer le groupe')).isDisabled()).toBe(true);
  });

  it('shows why the API refused the group', async () => {
    await describeGroup();
    await chooseParticipation('Faible');
    await (await stepButton('Suivant')).click();
    await (await stepButton('Créer le groupe')).click();

    http
      .expectOne(`${API}/learner-groups`)
      .flush({ errorCode: 'TRAINING_NOT_TAUGHT' }, { status: 403, statusText: 'Forbidden' });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Vous n’enseignez pas cette formation.',
    );
  });
});
