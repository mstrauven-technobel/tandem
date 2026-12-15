import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ReferenceDocumentImportResult } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ReferenceDocumentImportPage } from './reference-document-import-page';

const API = 'http://localhost:3000';
const documentId = '7f1c2a4e-0000-4000-8000-000000000001';

describe('ReferenceDocumentImportPage', () => {
  let fixture: ComponentFixture<ReferenceDocumentImportPage>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReferenceDocumentImportPage);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    // One training taught: the chips choose it.
    http.expectOne(`${API}/trainers/me`).flush({ trainings: ['DEV'] });
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const importButton = () =>
    Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Importer'),
    )!;
  const alertText = (selector: string) =>
    Array.from(element.querySelectorAll(selector)).map((alert) =>
      alert.textContent?.replace(/\s+/g, ' ').trim(),
    );

  const chooseFile = (file: File) => {
    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    // A browser fills `files` itself; the test sets what the trainer picked.
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
  };
  const typeTitle = (title: string) => {
    const input = element.querySelector<HTMLInputElement>('input[matInput]')!;
    input.value = title;
    input.dispatchEvent(new Event('input'));
  };
  const chooseConfidentiality = (value: string) => {
    const select = element.querySelector<HTMLSelectElement>('select')!;
    select.value = value;
    select.dispatchEvent(new Event('input'));
  };
  const attest = () => element.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();

  /** Everything filled in, then « Importer »: answers the request sent. */
  const fillAndSend = async (title = '  Documentation officielle de JavaScript  ') => {
    chooseFile(new File(['%PDF-1.4'], 'javascript.pdf', { type: 'application/pdf' }));
    typeTitle(title);
    chooseConfidentiality('PUBLIC');
    attest();
    await fixture.whenStable();
    importButton().click();
    return http.expectOne({ method: 'POST', url: `${API}/reference-documents` });
  };

  it('reminds of the licence, and waits for every field and the attestation', async () => {
    expect(alertText('.alert--warning')[0]).toContain('licence du document');
    expect(importButton().disabled).toBe(true);

    chooseFile(new File(['%PDF-1.4'], 'javascript.pdf'));
    typeTitle('Documentation officielle de JavaScript');
    chooseConfidentiality('PUBLIC');
    await fixture.whenStable();
    // Not attested yet.
    expect(importButton().disabled).toBe(true);

    attest();
    await fixture.whenStable();
    expect(importButton().disabled).toBe(false);
  });

  it('sends the PDF with its fields, then shows the flagged pages and those without text', async () => {
    const request = await fillAndSend();

    const body = request.request.body as FormData;
    expect(body.get('title')).toBe('Documentation officielle de JavaScript');
    expect(body.get('trainingCode')).toBe('DEV');
    expect(body.get('confidentiality')).toBe('PUBLIC');
    expect(body.get('containsNoPersonalData')).toBe('true');
    expect((body.get('file') as File).name).toBe('javascript.pdf');
    request.flush({
      status: 'IMPORTED',
      documentId,
      pageCount: 12,
      chunkCount: 30,
      flaggedPages: [3, 7],
      pagesWithoutText: [2],
    } satisfies ReferenceDocumentImportResult);
    await fixture.whenStable();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Document importé');
    expect(alertText('.alert--warning')).toEqual([
      expect.stringContaining('Formules suspectes repérées (p. 3, 7)') as unknown,
    ]);
    expect(alertText('.alert:not(.alert--warning)')).toEqual([
      expect.stringContaining('Pages sans texte lisible (p. 2)') as unknown,
    ]);
  });

  it('says when the file was already imported in this training', async () => {
    (await fillAndSend()).flush({
      status: 'ALREADY_INDEXED',
      documentId,
      pageCount: 12,
      flaggedPages: [],
    } satisfies ReferenceDocumentImportResult);
    await fixture.whenStable();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Document déjà importé');
    expect(element.querySelectorAll('.alert')).toHaveLength(0);
  });

  it('says why a file was refused, and keeps the form filled in', async () => {
    (await fillAndSend()).flush(
      { statusCode: 422, errorCode: 'ENCRYPTED' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'protégé par un mot de passe',
    );
    expect(importButton().disabled).toBe(false);
  });
});
