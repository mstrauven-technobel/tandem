import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSortHarness } from '@angular/material/sort/testing';
import { MatTabGroupHarness } from '@angular/material/tabs/testing';
import { provideRouter, Router } from '@angular/router';
import type { GenerationSummary, LearnerGroup } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { provideDates } from '../shared/dates';
import { HomePage } from './home-page';

const API = 'http://localhost:3000';
const groupId = '3f1e2d4c-5b6a-4c7d-8e9f-0a1b2c3d4e5f';
const groups = [
  { profile: { groupId, trainingCode: 'DEV', size: 12 }, endDate: '2027-03-01' },
] as unknown as LearnerGroup[];

const summary = (fields: Partial<GenerationSummary>): GenerationSummary => ({
  generationId: 'g-0',
  kind: 'LESSON_PLAN',
  status: 'PENDING_VALIDATION',
  trainingCode: 'DEV',
  notion: 'Notion',
  groupId: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  validatedAt: null,
  changes: { materials: [], profile: null },
  remainingErrorCount: 0,
  ...fields,
});
// As the API sends them: most recent first.
const generations = [
  summary({ generationId: 'g-3', notion: 'Les tableaux', createdAt: '2026-12-03T09:00:00.000Z' }),
  summary({
    generationId: 'g-2',
    kind: 'TEACHING_METHOD',
    notion: 'Les variables',
    groupId,
    status: 'APPROVED',
  }),
  summary({
    generationId: 'g-1',
    notion: 'Les boucles',
    groupId,
    status: 'APPROVED',
    remainingErrorCount: 2,
  }),
];

describe('HomePage', () => {
  let fixture: ComponentFixture<HomePage>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;
  let navigate: MockInstance<Router['navigate']>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideDates(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(HomePage);
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
  });

  afterEach(() => http.verify());

  /** Shows the page with the API's answers. */
  const open = async (list: GenerationSummary[], ownGroups: LearnerGroup[] = groups) => {
    fixture.detectChanges();
    http.expectOne(`${API}/generations`).flush(list);
    http.expectOne(`${API}/learner-groups`).flush(ownGroups);
    await fixture.whenStable();
  };
  const rows = () =>
    Array.from(element.querySelectorAll('tr.row')).map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    );

  it('offers each kind of request, the kind chosen ahead', async () => {
    await open(generations);

    const links = Array.from(element.querySelectorAll<HTMLAnchorElement>('a.kind-link'));
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/requests/new?kind=TEACHING_METHOD',
      '/requests/new?kind=LESSON_PLAN',
    ]);
    expect(element.querySelector('.kind--disabled')?.textContent).toContain('Support de cours');
  });

  it('lists the generations by kind, most recent first, with their group and state', async () => {
    await open(generations);
    const tabs = await loader.getHarness(MatTabGroupHarness);

    expect(await Promise.all((await tabs.getTabs()).map((tab) => tab.getLabel()))).toEqual([
      'Fiches méthode · 1',
      'Plans de cours · 2',
    ]);
    expect(rows()).toEqual([['Les variables', 'DEV · fin le 01/03/2027', '01/12/2026', 'Validé']]);

    await tabs.selectTab({ label: 'Plans de cours · 2' });
    expect(rows()).toEqual([
      ['Les tableaux', 'DEV · sans groupe', '03/12/2026', 'À valider'],
      [
        'Les boucles',
        'DEV · fin le 01/03/2027',
        '01/12/2026',
        'Validé 2 règle(s) non respectée(s)',
      ],
    ]);
  });

  it('says when a material or the group profile changed since', async () => {
    await open([
      summary({
        kind: 'TEACHING_METHOD',
        changes: {
          materials: [
            { materialId: 'dev-loops', title: 'Les boucles', citedVersion: 2, currentVersion: 3 },
          ],
          profile: { citedVersion: 1, currentVersion: 2 },
        },
      }),
    ]);

    expect(rows()).toEqual([
      ['Notion', 'DEV · sans groupe', '01/12/2026', 'À valider Support modifié Profil modifié'],
    ]);
  });

  it('sorts the list by the column chosen', async () => {
    await open(generations);
    await (await loader.getHarness(MatTabGroupHarness)).selectTab({ label: /Plans de cours/ });
    const [notion] = await (
      await loader.getHarness(MatSortHarness)
    ).getSortHeaders({
      label: 'Notion',
    });

    await notion.click();

    expect(rows().map(([first]) => first)).toEqual(['Les boucles', 'Les tableaux']);
  });

  it('opens a generation from its row, by click or with the keyboard', async () => {
    await open(generations);
    const row = element.querySelector<HTMLElement>('tr.row')!;

    row.click();
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(navigate.mock.calls).toEqual([[['/generations', 'g-2']], [['/generations', 'g-2']]]);
  });

  it('sends a trainer without a group to describe one first', async () => {
    await open([], []);

    expect(element.querySelector('.empty')?.textContent).toContain('Aucune génération');
    expect(element.querySelector('.empty a')?.getAttribute('href')).toBe('/groups/new');
  });

  it('sends a trainer with a group to a new request', async () => {
    await open([]);

    expect(element.querySelector('.empty a')?.getAttribute('href')).toBe('/requests/new');
  });
});
