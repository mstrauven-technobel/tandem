import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { DOCUMENT } from '@angular/common';
import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideDates } from '../shared/dates';
import { GenerationReview } from './generation-review';

const API = 'http://localhost:3000';
const firstId = '0b6f2c1a-3d4e-4f5a-8b9c-1d2e3f4a5b6c';
const secondId = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

/** A generation as a preview would show it: a text of the LLM, interpolated. */
@Component({
  imports: [GenerationReview],
  template: `<app-generation-review [generationId]="generationId()">
    <p class="llm-text">{{ text }}</p>
  </app-generation-review>`,
})
class Host {
  readonly generationId = signal(firstId);
  readonly text = '<script>alert(1)</script>';
}

describe('GenerationReview', () => {
  let fixture: ComponentFixture<Host>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideDates()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Host);
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const button = (text: RegExp) => loader.getHarness(MatButtonHarness.with({ text }));
  const generation = () => element.querySelector('.generation')!;
  /** Lets the approval resume after the answer, then renders. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const approve = async () => {
    await (await button(/Valider/)).click();
    return http.expectOne({ method: 'POST', url: `${API}/generations/${firstId}/approve` });
  };

  it('prints nothing of a generation not validated, and offers no print button', async () => {
    expect(generation().classList).toContain('print-hidden');
    expect(element.querySelector('.print-only')?.textContent).toContain('Validez cette génération');
    expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: /Imprimer/ }))).toHaveLength(
      0,
    );
  });

  it('shows the text of the LLM escaped, the same on screen and in print', () => {
    expect(element.querySelector('script')).toBeNull();
    expect(element.querySelector('.llm-text')?.textContent).toBe('<script>alert(1)</script>');
  });

  it('once validated, says so and prints the generation', async () => {
    const request = await approve();
    request.flush({
      generationId: firstId,
      status: 'APPROVED',
      validatedAt: '2026-12-11T10:00:00.000Z',
    });
    await settle();

    expect(element.querySelector('.status')?.textContent).toContain('Validée le 11/12/2026');
    expect(generation().classList).not.toContain('print-hidden');
    expect(element.querySelector('.print-only')).toBeNull();
    const print = vi
      .spyOn(TestBed.inject(DOCUMENT).defaultView!, 'print')
      .mockImplementation(() => {});
    await (await button(/Imprimer/)).click();
    expect(print).toHaveBeenCalledOnce();
  });

  it('shows why a validation is refused, and keeps the generation unprintable', async () => {
    (await approve()).flush(
      { statusCode: 409, errorCode: 'GENERATION_NOT_PENDING' },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('déjà été validée');
    expect(generation().classList).toContain('print-hidden');
  });

  it('waits again for a validation when a new generation is shown', async () => {
    (await approve()).flush({
      generationId: firstId,
      status: 'APPROVED',
      validatedAt: '2026-12-11T10:00:00.000Z',
    });
    await settle();

    fixture.componentInstance.generationId.set(secondId);
    await fixture.whenStable();

    expect(generation().classList).toContain('print-hidden');
    expect(await button(/Valider/)).toBeTruthy();
  });
});
