import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { provideRouter } from '@angular/router';
import type {
  GenerationSummary,
  ReferenceDocumentCitations,
  ReferenceDocumentSummary,
} from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../../shared/dates';
import { ReferenceDocumentListPage } from './reference-document-list-page';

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

describe('ReferenceDocumentListPage', () => {
  let fixture: ComponentFixture<ReferenceDocumentListPage>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideDates(),
        // No animation: the dialog closes at once, and `afterClosed()` emits at once.
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReferenceDocumentListPage);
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
      // The last cell holds only the « Retirer » button, an icon.
      ['Documentation officielle de JavaScript', 'DEV', '42', 'p. 3, 7', '14/12/2026', ''],
      ['Guide Git', 'DEV', '42', 'Aucune', '14/12/2026', ''],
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

  describe('deleting a document', () => {
    const documentId = '7f1c2a4e-0000-4000-8000-000000000001';
    const citationsUrl = `${API}/reference-documents/${documentId}/citations`;
    const ownGeneration = {
      generationId: '9a1b2c3d-0000-4000-8000-000000000001',
      kind: 'TEACHING_METHOD',
      notion: 'La boucle while',
      createdAt: '2026-12-10T08:00:00.000Z',
    } as GenerationSummary;

    /** The list with one document, then « Retirer » and its citations: answers the dialog. */
    const askToDelete = async (citations: ReferenceDocumentCitations) => {
      await answer([document()]);
      element.querySelector<HTMLButtonElement>('button[aria-label^="Retirer"]')!.click();
      // The dialog opens, then asks for the citations: not awaited with whenStable, which would
      // wait for that request to end.
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      http.expectOne(citationsUrl).flush(citations);
      await fixture.whenStable();
      return TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatDialogHarness);
    };
    const confirm = async (dialog: MatDialogHarness) => {
      await (await dialog.getHarness(MatButtonHarness.with({ text: 'Retirer' }))).click();
      const request = http.expectOne(`${API}/reference-documents/${documentId}`);
      expect(request.request.method).toBe('DELETE');
      return request;
    };

    it("shows the trainer's generations citing it and the others' number, and sends nothing on cancel", async () => {
      const dialog = await askToDelete({ generations: [ownGeneration], otherTrainerCount: 2 });

      expect(await dialog.getTitleText()).toBe(
        'Retirer « Documentation officielle de JavaScript » ?',
      );
      const text = (await dialog.getText()).replace(/\s+/g, ' ');
      expect(text).toContain('Fiche méthode · La boucle while · 10/12/2026');
      expect(text).toContain('2 génération(s) d’autres formateurs le citent aussi.');
      const link = globalThis.document.querySelector('mat-dialog-container a');
      expect(link?.getAttribute('href')).toBe(`/generations/${ownGeneration.generationId}`);

      await (await dialog.getHarness(MatButtonHarness.with({ text: 'Annuler' }))).click();
      await fixture.whenStable();
      // afterEach: http.verify() fails on any request sent.
    });

    it('deletes the document once confirmed, then reads the list again', async () => {
      const dialog = await askToDelete({ generations: [], otherTrainerCount: 0 });
      expect(await dialog.getText()).toContain('Aucune génération ne le cite.');

      (await confirm(dialog)).flush(null, { status: 204, statusText: 'No Content' });
      // Not whenStable: it would wait for the list read again, answered just below.
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();

      await answer([]);
      expect(element.querySelector('h2')?.textContent).toBe('Aucun document importé');
    });

    it('says why the deletion failed, and reads the list again', async () => {
      const dialog = await askToDelete({ generations: [], otherTrainerCount: 0 });

      (await confirm(dialog)).flush(
        { statusCode: 429, errorCode: 'IMPORT_IN_PROGRESS' },
        { status: 429, statusText: 'Too Many Requests' },
      );
      // Not whenStable: it would wait for the list read again, answered just below.
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      await answer([document()]);

      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'Un autre PDF est en cours d’import',
      );
    });
  });
});
