import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatTabGroupHarness } from '@angular/material/tabs/testing';
import type { GeneratedTeachingMethod } from '@tandem/schemas';
import { beforeEach, describe, expect, it } from 'vitest';
import { DiagramRenderer } from '../shared/diagram-renderer';
import { type SolutionStatusEvent, TeachingMethodPreview } from './teaching-method-preview';

// Markup in every text the LLM writes: it must reach the screen as text (OWASP LLM05).
const markup = '<img src=x onerror=alert(1)>';
const source = { kind: 'MATERIAL' as const, materialId: 'dev-loops', version: 1, sectionId: 'for' };
const card: GeneratedTeachingMethod = {
  methodCode: 'PAIR_PROGRAMMING',
  title: `Titre ${markup}`,
  justification: { text: `Pourquoi ${markup}`, sources: [source] },
  steps: [{ title: `Étape ${markup}`, durationMin: 30, instructions: `Consigne ${markup}` }],
  materials: [`Matériel ${markup}`],
  variant: `Variante ${markup}`,
  content: [
    {
      title: `Section ${markup}`,
      text: `Matière ${markup}`,
      diagram: `flowchart TD\n  A[${markup}]`,
      sources: [source],
    },
  ],
  exercises: [
    {
      targetLevel: 0,
      statement: `Énoncé \`${markup}\` ${markup}`,
      solution: `Corrigé ${markup}`,
      solutionStatus: 'TO_VERIFY',
    },
    {
      bonus: true,
      statement: 'Dessiner la boucle.',
      solution: `Corrigé dessiné ${markup}`,
      solutionDiagram: `flowchart TD\n  B[${markup}]`,
      solutionStatus: 'VERIFIED',
    },
  ],
};

describe('TeachingMethodPreview', () => {
  let fixture: ComponentFixture<TeachingMethodPreview>;

  beforeEach(() => {
    // Mermaid cannot draw them: each diagram falls back to its source, shown as text.
    TestBed.configureTestingModule({
      providers: [
        { provide: DiagramRenderer, useValue: { render: () => Promise.reject(new Error()) } },
      ],
    });
  });

  const render = async (solutionsCheckable = false) => {
    fixture = TestBed.createComponent(TeachingMethodPreview);
    fixture.componentRef.setInput('teachingMethod', card);
    fixture.componentRef.setInput('remainingErrors', []);
    fixture.componentRef.setInput('solutionsCheckable', solutionsCheckable);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const loader = () => TestbedHarnessEnvironment.loader(fixture);
  const selectTab = async (label: string) =>
    (await loader().getHarness(MatTabGroupHarness)).selectTab({ label });

  it('shows every text of the LLM as text, never as HTML', async () => {
    const element = await render();
    const shown = [element.textContent];
    for (const label of ['Matière', 'Exercices · 2']) {
      await selectTab(label);
      shown.push(element.textContent);
    }

    expect(element.querySelector('img, script')).toBeNull();
    const texts = shown.join(' ');
    for (const text of ['Titre', 'Pourquoi', 'Étape', 'Consigne', 'Matériel', 'Variante']) {
      expect(texts).toContain(`${text} ${markup}`);
    }
    for (const text of ['Section', 'Matière', 'Corrigé', 'Corrigé dessiné']) {
      expect(texts).toContain(`${text} ${markup}`);
    }
    for (const node of ['A', 'B']) expect(texts).toContain(`${node}[${markup}]`);
    // The code span of the statement is text too, in a <code>.
    expect(element.querySelector('.exercise .text code')?.textContent).toBe(markup);
  });

  it('asks the page to save a ticked solution, and keeps the box as the card says', async () => {
    await render(true);
    const changes: SolutionStatusEvent[] = [];
    fixture.componentInstance.solutionStatusChanged.subscribe((change) => changes.push(change));
    await selectTab('Exercices · 2');
    const box = await loader().getHarness(MatCheckboxHarness.with({ label: 'Corrigé vérifié' }));

    await box.check();

    expect(changes).toEqual([{ exerciseNumber: 1, solutionStatus: 'VERIFIED' }]);
    expect(await box.isChecked()).toBe(false);
  });

  it('locks the boxes while the solutions cannot be checked', async () => {
    await render(false);
    await selectTab('Exercices · 2');

    const box = await loader().getHarness(MatCheckboxHarness.with({ label: 'Corrigé vérifié' }));

    expect(await box.isDisabled()).toBe(true);
  });
});
