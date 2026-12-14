import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ReferenceDocumentSummary } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../shared/dates';
import { ReferenceDocumentList } from './reference-document-list';

const API = 'http://localhost:3000';

const document = (overrides: Partial<ReferenceDocumentSummary> = {}): ReferenceDocumentSummary => ({
  documentId: '7f1c2a4e-0000-4000-8000-000000000001',
  title: 'Documentation officielle de JavaScript',
  trainingCode: 'DEV',
  confidentiality: 'PUBLIC',
  pageCount: 42,
  flaggedPages: [],
  createdAt: '2026-12-14T09:30:00.000Z',
  ...overrides,
});

describe('ReferenceDocumentList', () => {
  let fixture: ComponentFixture<ReferenceDocumentList>;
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
    fixture = TestBed.createComponent(ReferenceDocumentList);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const answer = async (documents: ReferenceDocumentSummary[]) => {
    http.expectOne(`${API}/reference-documents`).flush(documents);
    await fixture.whenStable();
  };
  const rows = () =>
    Array.from(element.querySelectorAll('tr[mat-row]')).map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    );

  it('shows each document with its training, pages, flagged pages and import day', async () => {
    await answer([
      document({ flaggedPages: [3, 7] }),
      document({ documentId: '7f1c2a4e-0000-4000-8000-000000000002', title: 'Guide Git' }),
    ]);

    expect(rows()).toEqual([
      ['Documentation officielle de JavaScript', 'DEV', '42', 'p. 3, 7', '14/12/2026'],
      ['Guide Git', 'DEV', '42', 'Aucune', '14/12/2026'],
    ]);
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/reference-documents/import');
  });

  it('shows a title from the PDF as text, never as HTML', async () => {
    await answer([document({ title: '<img src=x onerror=alert(1)>' })]);

    expect(element.querySelector('td img')).toBeNull();
    expect(rows()[0]?.[0]).toBe('<img src=x onerror=alert(1)>');
  });

  it('offers to import a first PDF when there is none', async () => {
    await answer([]);

    expect(element.querySelector('h2')?.textContent).toBe('Aucun document importé');
    expect(element.querySelector('a')?.textContent?.trim()).toBe('Importer un PDF');
  });

  it('says why the documents could not be loaded', async () => {
    http.expectOne(`${API}/reference-documents`).error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('L’API ne répond pas');
  });
});
