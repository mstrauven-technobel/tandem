import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ReferenceDocumentApi } from './reference-document-api';

const API = 'http://localhost:3000';

describe('ReferenceDocumentApi.import', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the PDF and its fields as multipart, the attestation included', () => {
    const file = new File(['%PDF-1.7'], 'javascript.pdf', { type: 'application/pdf' });
    void TestBed.inject(ReferenceDocumentApi).import({
      file,
      title: 'Documentation officielle de JavaScript',
      trainingCode: 'DEV',
      confidentiality: 'PUBLIC',
    });

    const request = http.expectOne(`${API}/reference-documents`);
    expect(request.request.method).toBe('POST');
    // The browser writes the content type with its boundary: the front must not set it.
    expect(request.request.headers.has('Content-Type')).toBe(false);
    const body = request.request.body as FormData;
    expect([...body.keys()]).toEqual([
      'title',
      'trainingCode',
      'confidentiality',
      'containsNoPersonalData',
      'file',
    ]);
    expect(body.get('containsNoPersonalData')).toBe('true');
    expect(body.get('file')).toBe(file);
    request.flush({});
  });
});
