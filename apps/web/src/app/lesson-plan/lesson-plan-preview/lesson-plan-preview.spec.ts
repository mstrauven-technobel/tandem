import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MatTabGroupHarness } from '@angular/material/tabs/testing';
import type { LessonPlanProposal, LessonPlanSettings, RemainingError } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { RULE_MESSAGES } from '../../generations/remaining-error-message';
import {
  EXERCISE_RULES,
  TEACHING_METHOD_RULES,
} from '../../teaching-method/teaching-method-checked-rules';
import { lessonPlanRules } from '../lesson-plan-checked-rules';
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
  let fixture: ComponentFixture<LessonPlanPreview>;
  const render = async (remainingErrors: RemainingError[] = []) => {
    fixture = TestBed.createComponent(LessonPlanPreview);
    fixture.componentRef.setInput('plan', plan);
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('remainingErrors', remainingErrors);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const tabs = () => TestbedHarnessEnvironment.loader(fixture).getHarness(MatTabGroupHarness);
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();

  it('folds its rules with the settings applied, and counts those met', async () => {
    const element = await render([{ rule: 'BREAK_MISSING', location: { day: 1 } }]);

    expect(text(element.querySelector('mat-panel-title'))).toBe('Règles du plan 10 / 11');
    const rules = Array.from(element.querySelectorAll('.rules li'));
    expect(rules.map(text)).toEqual([
      '2 jour(s), numérotés dans l’ordre',
      '4 h de théorie au total',
      'Des journées de 7 h au plus',
      'Des blocs de théorie de 45 min au plus',
      'Une pause au moins toutes les 1 h 30',
      'De la pratique entre deux blocs de théorie',
      'Un récap seulement sur une notion déjà enseignée',
      'Aucune activité imposée',
      'Un fil conducteur, rappelé chaque jour',
      'Chaque bloc de théorie cite un extrait des supports',
      'Des durées en minutes entières',
    ]);
    expect(rules.filter((rule) => rule.classList.contains('broken')).map(text)).toEqual([
      'Une pause au moins toutes les 1 h 30',
    ]);
  });

  it('leaves no rule of the API out of the lines of a plan or a card', () => {
    const checked = [
      ...lessonPlanRules(settings),
      ...TEACHING_METHOD_RULES,
      ...EXERCISE_RULES,
    ].flatMap(({ rules }) => rules);

    expect(new Set(checked)).toEqual(new Set(Object.keys(RULE_MESSAGES)));
  });

  it('shows one tab per day, with its length, its storyline hooks and its blocks', async () => {
    const element = await render([
      { rule: 'THEORY_BLOCK_TOO_LONG', location: { day: 1, block: 1 } },
    ]);
    const group = await tabs();

    expect(await Promise.all((await group.getTabs()).map((tab) => tab.getLabel()))).toEqual([
      'Jour 1 · 1 h 45',
      'Jour 2 · 15 min',
      'Sources',
    ]);
    // The day with a broken block is marked, so the trainer finds it without opening every day.
    const marked = Array.from(element.querySelectorAll('[role="tab"]')).map(
      (tab) => tab.querySelector('.broken-icon') !== null,
    );
    expect(marked).toEqual([true, false, false]);
    expect(text(element.querySelector('.hook'))).toBe('La caisse compte les articles.');
    const rows = Array.from(element.querySelectorAll('tbody tr'));
    // The type, the duration, then the title and what the block teaches, each on its own line.
    const cells = (row: Element) => {
      const [kind, duration, content] = Array.from(row.querySelectorAll('td'));
      return [text(kind), text(duration), ...Array.from(content.children).map(text)];
    };
    expect(rows.map(cells)).toEqual([
      ['Théorie', '45 min', 'La boucle for', 'for'],
      ['Pratique', '30 min', 'Table de multiplication'],
      ['Pause', '15 min', 'Pause'],
      ['Activité', '15 min', 'Quiz', 'Quiz de validation'],
    ]);
    expect(rows.map((row) => row.classList.contains('broken'))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    await group.selectTab({ label: 'Jour 2 · 15 min' });
    expect(text(element.querySelector('.hook'))).toBe('Le stock se vide.');
  });

  it('lists every source of the plan once, in its own tab', async () => {
    const element = await render();
    await (await tabs()).selectTab({ label: 'Sources' });

    expect(Array.from(element.querySelectorAll('.sources li')).map(text)).toEqual([
      'Support dev-loops, version 2, section for',
    ]);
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
