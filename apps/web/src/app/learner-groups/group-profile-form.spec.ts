import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatRadioGroupHarness } from '@angular/material/radio/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import type { Competency, GroupPersona } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
      providers: [provideHttpClient(), provideHttpClientTesting()],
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

  const button = (text: string) =>
    Array.from(element.querySelectorAll('button')).find((b) => b.textContent?.includes(text))!;
  const select = (index: number, value: string) => {
    const field = element.querySelectorAll('select')[index];
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  const type = (selector: string, value: string) => {
    const input = element.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const targets = () => loader.getHarness(MatSelectHarness);
  /** Picks the card of a persona, by the start of its name. */
  const pickPersona = async (name: string) =>
    (await loader.getHarness(MatRadioGroupHarness)).checkRadioButton({
      label: new RegExp(`^${name}`),
    });
  /** Ticks DEV-LOOPS, picks the persona, then prefills a group of 12. */
  const prefill = async (personaName = 'Renforcement') => {
    await (await targets()).clickOptions({ text: 'Label of DEV-LOOPS' });
    await pickPersona(personaName);
    await fixture.whenStable();
    button('Préremplir').click();
    await fixture.whenStable();
  };
  /** Lets the submit callback resume after the answer, then renders. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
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

  it('starting from scratch lists only the targeted competencies, levels to enter', async () => {
    await prefill('Partir de zéro');

    const levelRows = Array.from(element.querySelectorAll('.level-name')).map((row) =>
      row.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(levelRows).toEqual(['Label of DEV-LOOPS · total 0 / 12']);
    expect(element.textContent).toContain('Secteurs d’origine · total 0 / 12');
  });

  it('prefills the counts from the persona, with the direct prerequisites', async () => {
    await prefill();

    const levelRows = Array.from(element.querySelectorAll('.level-name')).map((row) =>
      row.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(levelRows).toEqual([
      'Label of DEV-LOOPS · total 12 / 12',
      'Label of DEV-VARIABLES · total 12 / 12',
    ]);
    expect(element.textContent).toContain('Secteurs d’origine · total 12 / 12');
  });

  it('saves the trainer’s input, without the persona, and shows version 1', async () => {
    await prefill();
    type('input[type="date"]', '2027-03-31');
    select(1, 'MEDIUM');
    await fixture.whenStable();

    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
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

    request.flush({ profile: { size: 12, version: 1 } });
    await settle();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('version 1');
  });

  it('names the sections to correct instead of sending a wrong total', async () => {
    await prefill();
    type('input[type="date"]', '2027-03-31');
    select(1, 'MEDIUM');
    type('.grid input', '1'); // Administration: a minority of one, and a total of 13.
    await fixture.whenStable();

    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();

    http.expectNone(`${API}/learner-groups`);
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'À corriger : Secteurs d’origine.',
    );
  });
});
