import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type {
  CreatedTeachingMethod,
  LearnerGroup,
  TeachingMethodProposal,
  Trainer,
} from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../shared/dates';
import { TeachingMethodRequest } from './teaching-method-request';

const API = 'http://localhost:3000';
const groupId = '3f1e2d4c-5b6a-4c7d-8e9f-0a1b2c3d4e5f';

const profile = { trainings: ['DEV'] } as unknown as Trainer;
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
const proposal: TeachingMethodProposal = {
  methodCode: 'PAIR_PROGRAMMING',
  title: 'La boucle while en binômes',
  justification: { text: 'Le concret aide.', sources: [source] },
  steps: [{ title: 'Pratique', durationMin: 30, instructions: 'Écrire une boucle.' }],
  materials: [],
  variant: 'Seul.',
  content: [{ title: 'La boucle while', text: '<script>alert(1)</script>', sources: [source] }],
};

describe('TeachingMethodRequest', () => {
  let fixture: ComponentFixture<TeachingMethodRequest>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideDates()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TeachingMethodRequest);
    element = fixture.nativeElement as HTMLElement;
    // The training select asks once rendered (ngOnInit).
    await fixture.whenStable();
    http.expectOne(`${API}/trainers/me`).flush(profile);
    http.expectOne(`${API}/learner-groups`).flush(groups);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const notion = () => element.querySelector<HTMLInputElement>('input:not([type])')!;
  const groupSelect = () => element.querySelectorAll<HTMLSelectElement>('select')[0];

  const fill = async (text: string) => {
    notion().value = text;
    notion().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  /** Lets the submit callback resume after the answer, then renders. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const send = async () => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  it('offers only the groups of the chosen training, the only training being chosen', () => {
    const options = Array.from(groupSelect().options).map((option) => option.textContent?.trim());

    expect(options).toEqual([
      'Sans groupe (fiche standard)',
      'Groupe de 12 apprenants, fin le 01/03/2027',
    ]);
  });

  it('sends nothing while the notion is blank', async () => {
    await fill('   ');
    await send();

    http.expectNone(`${API}/teaching-methods`);
    expect(element.textContent).toContain('Entre 1 et 200 caractères.');
  });

  it('sends the request without group, then shows the card with its text escaped', async () => {
    await fill(' La boucle while ');
    await send();

    const post = http.expectOne({ method: 'POST', url: `${API}/teaching-methods` });
    expect(post.request.body).toEqual({
      trainingCode: 'DEV',
      notion: 'La boucle while',
      durationMin: 30,
    });
    const created: CreatedTeachingMethod = {
      generationId: 'g-1',
      proposal,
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

  it('sends the chosen group, and shows the message of a refusal', async () => {
    groupSelect().value = groupId;
    groupSelect().dispatchEvent(new Event('input'));
    await fill('La boucle for');
    await send();

    const post = http.expectOne({ method: 'POST', url: `${API}/teaching-methods` });
    expect(post.request.body).toMatchObject({ groupId });
    post.flush(
      { statusCode: 429, errorCode: 'GENERATION_IN_PROGRESS' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('déjà en cours');
    expect(element.querySelector('app-teaching-method-preview')).toBeNull();
  });
});
