import type { GroupDescription } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { buildLessonPlanPrompt, type LessonPlanPromptInput } from './build-lesson-plan-prompt.js';
import { LESSON_PLAN_SYSTEM_PROMPT } from './prompts/lesson-plan.prompt.js';

const request: LessonPlanPromptInput = {
  notion: 'Les boucles',
  settings: {
    dayCount: 2,
    theoryDurationMin: 300,
    dayLengthMin: 420,
    maxTheoryBlockMin: 45,
    breakEveryMin: 90,
    imposedActivities: ['ICE_BREAKER'],
  },
  group: null,
  materialExcerpts: [
    {
      materialId: 'dev-loops',
      version: 2,
      sectionId: 'concept-while-loop',
      content: 'La boucle while répète son bloc.',
    },
    {
      materialId: 'dev-loops',
      version: 2,
      sectionId: 'pitfall-off-by-one',
      content: 'Une condition <= lit une case de trop.',
    },
  ],
};

describe('buildLessonPlanPrompt', () => {
  it('keeps the instructions apart from the request (OWASP LLM01)', () => {
    const { instructions, input } = buildLessonPlanPrompt(request);

    expect(instructions).toBe(LESSON_PLAN_SYSTEM_PROMPT);
    expect(input).not.toContain(LESSON_PLAN_SYSTEM_PROMPT);
  });

  it('writes every setting the validation checks, the day count first', () => {
    const { input } = buildLessonPlanPrompt(request);

    expect(input).toContain(
      [
        'Nombre de jours : 2',
        'Théorie totale : 300 minutes',
        "Durée maximale d'une journée : 420 minutes",
        "Durée maximale d'un bloc de théorie : 45 minutes",
        'Pause au plus tard toutes les 90 minutes',
        'Activités imposées : ICE_BREAKER (Brise-glace)',
      ].join('\n'),
    );
  });

  it('says when no activity is imposed', () => {
    const { input } = buildLessonPlanPrompt({
      ...request,
      settings: { ...request.settings, imposedActivities: [] },
    });

    expect(input).toContain('Activités imposées : aucune');
  });

  it('gives each section its citation line, outside its frame, and returns it as a provided source', () => {
    const { input, providedSources } = buildLessonPlanPrompt(request);
    const source = {
      kind: 'MATERIAL',
      materialId: 'dev-loops',
      version: 2,
      sectionId: 'pitfall-off-by-one',
    };

    expect(input).toContain(
      `Pour citer : ${JSON.stringify(source)}\n<document source="dev-loops:2:pitfall-off-by-one#0">`,
    );
    // The excerpt is framed: its "<" cannot open a tag.
    expect(input).toContain('Une condition &lt;= lit une case de trop.');
    expect(providedSources).toEqual([{ ...source, sectionId: 'concept-while-loop' }, source]);
  });

  it('asks for a standard plan without a group, and gives the aggregated profile with one', () => {
    const group = { size: 12, participation: 'LOW' } as GroupDescription;

    expect(buildLessonPlanPrompt(request).input).toContain(
      'Aucun profil de groupe : plan standard.',
    );
    expect(buildLessonPlanPrompt({ ...request, group }).input).toContain('"participation":"LOW"');
  });
});
