import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatExpansionPanelHarness } from '@angular/material/expansion/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { provideRouter, Router } from '@angular/router';
import type { Competency, LearnerGroup } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideDates } from '../../shared/dates';
import { GroupProfilePage } from './group-profile-page';

const API = 'http://localhost:3000';

/** Where the page goes once the group is deleted. */
@Component({ template: '' })
class GroupsPage {}
const groupId = '7f1c2a4e-0000-4000-8000-000000000001';

const group = (version: number): LearnerGroup => ({
  profile: {
    groupId,
    trainingCode: 'DEV',
    size: 12,
    backgrounds: [
      { sector: 'IT', count: 10 },
      { sector: 'OTHER', count: 2 },
    ],
    experience: [{ range: '0-2', count: 12 }],
    competencies: [{ code: 'DEV-LOOPS', levels: { '0': 6, '1': 6, '2': 0, '3': 0, unknown: 0 } }],
    softSkills: [],
    participation: 'MEDIUM',
    sources: ['TRAINER'],
    version,
    updatedAt: '2026-12-01T10:00:00.000Z',
  },
  endDate: '2027-03-31',
});
const framework = [
  {
    code: 'DEV-LOOPS',
    trainingCode: 'DEV',
    label: 'Boucles',
    levelDescriptions: {},
    prerequisites: [],
  },
] as unknown as Competency[];

describe('GroupProfilePage', () => {
  let fixture: ComponentFixture<GroupProfilePage>;
  let http: HttpTestingController;
  let element: HTMLElement;
  let loader: HarnessLoader;

  const open = async (answer: () => Promise<void> | void) => {
    fixture.componentRef.setInput('groupId', groupId);
    fixture.detectChanges();
    await answer();
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'groups', component: GroupsPage }]),
        provideDates(),
        // No animation: the dialog closes at once, and `afterClosed()` emits at once.
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GroupProfilePage);
    element = fixture.nativeElement as HTMLElement;
    loader = TestbedHarnessEnvironment.loader(fixture);
  });

  afterEach(() => http.verify());

  /** The saved group, then the framework of its training for the competency labels. */
  const openGroup = () =>
    open(async () => {
      http.expectOne(`${API}/learner-groups/${groupId}`).flush(group(3));
      // The training is known once the group is in: its framework is asked for.
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      http.expectOne(`${API}/competencies?trainingCode=DEV`).flush(framework);
    });
  const saveButton = () => loader.getHarness(MatButtonHarness.with({ text: 'Enregistrer' }));
  const headers = async () => {
    const panels = await loader.getAllHarnesses(MatExpansionPanelHarness);
    const entries = await Promise.all(
      panels.map(async (panel) => [await panel.getTitle(), (await panel.getDescription())?.trim()]),
    );
    return Object.fromEntries(entries) as Record<string, string>;
  };
  const chooseParticipation = async (label: string) => {
    const toggles = await loader.getHarness(MatButtonToggleGroupHarness);
    const [toggle] = await toggles.getToggles({ text: label });
    await toggle.check();
  };

  it('shows the saved profile, folded, and saves nothing unchanged', async () => {
    await openGroup();

    expect(element.textContent?.replace(/\s+/g, ' ')).toContain('DEV · 31/03/2027');
    expect(await headers()).toEqual({
      'Taille et participation': '12 apprenants · participation moyenne',
      'Secteurs d’origine': 'Informatique 10 · Autres 2',
      'Expérience professionnelle': '0 à 2 ans 12',
      Compétences: 'Boucles',
      'Soft skills': 'Aucune : à saisir si vous les connaissez',
      'Sources du profil': 'Formateur',
    });
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });

  it('saves the next version from the one it was loaded from', async () => {
    await openGroup();
    await chooseParticipation('Forte');
    await (await saveButton()).click();

    const request = http.expectOne(`${API}/learner-groups/${groupId}/profile`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      description: {
        trainingCode: 'DEV',
        size: 12,
        backgrounds: [
          { sector: 'IT', count: 10 },
          { sector: 'OTHER', count: 2 },
        ],
        experience: [{ range: '0-2', count: 12 }],
        competencies: [
          { code: 'DEV-LOOPS', levels: { '0': 6, '1': 6, '2': 0, '3': 0, unknown: 0 } },
        ],
        softSkills: [],
        participation: 'HIGH',
      },
      expectedVersion: 3,
    });

    const next = group(4);
    request.flush({ ...next, profile: { ...next.profile, participation: 'HIGH' } });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    // The snack bar opens in an overlay, outside the page.
    const overlay = TestbedHarnessEnvironment.documentRootLoader(fixture);
    expect(await (await overlay.getHarness(MatSnackBarHarness)).getMessage()).toBe(
      'Profil enregistré.',
    );
    // Saved: the form starts again from version 4, unchanged.
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });

  it('flags a wrong section in its header and keeps saving off', async () => {
    await openGroup();
    const [panel] = await loader.getAllHarnesses(MatExpansionPanelHarness);
    await panel.expand();
    await (await panel.getHarness(MatInputHarness)).setValue('4');

    expect((await headers())['Secteurs d’origine']).toBe('Total 12 / 4');
    expect(await (await saveButton()).isDisabled()).toBe(true);
  });

  it('says when the profile changed elsewhere meanwhile', async () => {
    await openGroup();
    await chooseParticipation('Faible');
    await (await saveButton()).click();

    http
      .expectOne(`${API}/learner-groups/${groupId}/profile`)
      .flush({ errorCode: 'VERSION_CONFLICT' }, { status: 409, statusText: 'Conflict' });
    // The answer settles after the click handler's promise.
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Ce profil a été modifié ailleurs entre-temps',
    );
  });

  it('says the group is not found, another trainer’s included', async () => {
    await open(() =>
      http
        .expectOne(`${API}/learner-groups/${groupId}`)
        .flush(null, { status: 404, statusText: 'Not Found' }),
    );

    expect(element.querySelector('[role="alert"]')?.textContent).toBe('Ce groupe est introuvable.');
  });

  describe('deleting the group', () => {
    const askToDelete = async () => {
      await openGroup();
      await (
        await loader.getHarness(MatButtonHarness.with({ text: /Supprimer le groupe/ }))
      ).click();
      return TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatDialogHarness);
    };

    it('asks first, and sends nothing when the trainer cancels', async () => {
      const dialog = await askToDelete();

      expect(await dialog.getTitleText()).toBe('Supprimer ce groupe ?');
      await (await dialog.getHarness(MatButtonHarness.with({ text: 'Annuler' }))).click();
      await fixture.whenStable();
      // afterEach: http.verify() fails on any request sent.
    });

    it('deletes the group once confirmed, then goes back to the list', async () => {
      const dialog = await askToDelete();
      await (await dialog.getHarness(MatButtonHarness.with({ text: 'Supprimer' }))).click();

      const request = http.expectOne(`${API}/learner-groups/${groupId}`);
      expect(request.request.method).toBe('DELETE');
      request.flush(null, { status: 204, statusText: 'No Content' });
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/groups');
    });
  });
});
