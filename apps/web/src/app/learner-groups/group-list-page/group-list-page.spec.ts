import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { LearnerGroup } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../../shared/dates';
import { GroupListPage } from './group-list-page';

const API = 'http://localhost:3000';
const groupId = '7f1c2a4e-0000-4000-8000-000000000001';

describe('GroupListPage', () => {
  let fixture: ComponentFixture<GroupListPage>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideDates(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GroupListPage);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const answer = async (groups: LearnerGroup[]) => {
    http.expectOne(`${API}/learner-groups`).flush(groups);
    await fixture.whenStable();
  };
  const links = () =>
    Array.from(element.querySelectorAll('a')).map((link) => ({
      text: link.textContent?.replace(/\s+/g, ' ').trim(),
      href: link.getAttribute('href'),
    }));

  it('lists each group as a link to its profile, then how long it is kept', async () => {
    await answer([
      { profile: { groupId, trainingCode: 'DEV', size: 12 }, endDate: '2027-03-31' },
    ] as LearnerGroup[]);

    // The title, then the size at the end of the line.
    expect(links()).toEqual([
      { text: 'Nouveau groupe', href: '/groups/new' },
      { text: 'DEV · fin le 31/03/202712', href: `/groups/${groupId}` },
    ]);
    expect(element.querySelector('.retention')?.getAttribute('aria-label')).toContain(
      'fin de la session + 3 mois, puis supprimé',
    );
  });

  it('offers to describe a first group when there is none', async () => {
    await answer([]);

    expect(element.querySelector('h2')?.textContent).toBe('Aucun groupe');
    expect(links()).toEqual([{ text: 'Décrire un groupe', href: '/groups/new' }]);
  });

  it('says why the groups could not be loaded', async () => {
    // No answer at all: the API is not running.
    http.expectOne(`${API}/learner-groups`).error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('L’API ne répond pas');
  });
});
