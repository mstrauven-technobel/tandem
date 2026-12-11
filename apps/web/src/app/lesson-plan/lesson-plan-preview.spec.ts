import { TestBed } from '@angular/core/testing';
import type { LessonPlanProposal, LessonPlanSettings, RemainingError } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { LessonPlanPreview } from './lesson-plan-preview';

const source = { kind: 'MATERIAL' as const, materialId: 'dev-loops', version: 2, sectionId: 'for' };
const plan: LessonPlanProposal = {
  storyline: {
    context: '<img src=x onerror=alert(1)>',
    hooks: [
      { day: 1, sequence: 1, text: 'La caisse compte les articles.' },
      { day: 2, sequence: 1, text: 'Le stock se vide.' },
    ],
  },
  days: [
    {
      day: 1,
      blocks: [
        {
          kind: 'THEORY',
          title: 'La boucle for',
          durationMin: 45,
          notions: ['for'],
          sources: [source],
        },
        { kind: 'PRACTICE', title: 'Table de multiplication', durationMin: 30 },
        { kind: 'BREAK', title: 'Pause', durationMin: 15 },
        { kind: 'ACTIVITY', title: 'Quiz', durationMin: 15, activityCode: 'QUIZ' },
      ],
    },
    { day: 2, blocks: [{ kind: 'RECAP', title: 'Récap', durationMin: 15, notions: ['for'] }] },
  ],
};
const settings: LessonPlanSettings = {
  dayCount: 2,
  theoryDurationMin: 240,
  dayLengthMin: 420,
  maxTheoryBlockMin: 45,
  breakEveryMin: 90,
  imposedActivities: [],
};

describe('LessonPlanPreview', () => {
  const render = async (remainingErrors: RemainingError[] = []) => {
    const fixture = TestBed.createComponent(LessonPlanPreview);
    fixture.componentRef.setInput('plan', plan);
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('remainingErrors', remainingErrors);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();

  it('shows the settings the API applied', async () => {
    const element = await render();

    expect(text(element.querySelector('mat-card-subtitle'))).toBe(
      '2 jour(s) · 4 h de théorie · en attente de votre validation',
    );
    const terms = Array.from(element.querySelectorAll('.settings dt, .settings dd')).map(text);
    expect(terms).toEqual([
      'Jours',
      '2',
      'Théorie totale',
      '4 h',
      'Journée',
      '7 h au plus',
      'Bloc de théorie',
      '45 min au plus',
      'Pause',
      'au moins toutes les 1 h 30',
      'Activités imposées',
      'aucune',
    ]);
  });

  it('shows each day with its length, its storyline hooks and its blocks', async () => {
    const element = await render();
    const [first, second] = Array.from(
      element.querySelectorAll('section[aria-labelledby^="day-"]'),
    );

    expect(text(first?.querySelector('h3'))).toBe('Jour 1 · 1 h 45');
    expect(text(first?.querySelector('.hook'))).toBe('La caisse compte les articles.');
    const rows = Array.from(first.querySelectorAll('tbody tr')).map((row) =>
      Array.from(row.querySelectorAll('td > *, td:not(:has(*))')).map(text),
    );
    expect(rows).toEqual([
      [
        'Théorie',
        '45 min',
        'La boucle for',
        'for',
        'Sources : Support dev-loops, version 2, section for',
      ],
      ['Pratique', '30 min', 'Table de multiplication'],
      ['Pause', '15 min', 'Pause'],
      ['Activité', '15 min', 'Quiz', 'Quiz de validation'],
    ]);
    expect(text(second?.querySelector('.hook'))).toBe('Le stock se vide.');
  });

  it('shows the text of the LLM as text, never as HTML', async () => {
    const element = await render();

    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('lists the rules the plan still breaks, only when there are some', async () => {
    expect((await render()).querySelector('.alert')).toBeNull();

    const element = await render([
      { rule: 'THEORY_BLOCK_TOO_LONG', location: { day: 1, block: 1 } },
    ]);

    expect(text(element.querySelector('.alert li'))).toBe(
      'Un bloc de théorie dépasse la durée maximale (jour 1, bloc 1).',
    );
  });
});
