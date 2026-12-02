import { describe, expect, it } from 'vitest';
import {
  CourseMaterialSchema,
  SECTION_CONTENT_MAX_LENGTH,
  type CourseMaterial,
} from './course-material.js';

const validMaterial = (): CourseMaterial => ({
  id: 'dev-loops',
  title: 'Les boucles',
  trainingCode: 'DEV',
  module: 'Bases de Java',
  version: 3,
  templateVersion: '1.0',
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  targetCompetencies: ['DEV-LOOPS'],
  prerequisiteCompetencies: ['DEV-VARIABLES'],
  objectives: ['Écrire une boucle for sur un tableau'],
  sections: [
    {
      id: 'concept-for',
      kind: 'CONCEPT',
      title: 'La boucle for',
      notion: 'boucle for',
      content: 'Une boucle `for` répète un bloc un nombre connu de fois.',
      competencyCodes: ['DEV-LOOPS'],
    },
    {
      id: 'exercise-3-2',
      kind: 'EXERCISE',
      title: 'Somme d’un tableau',
      number: 'Ex. 3.2',
      difficulty: 2,
      durationMin: 20,
      content: 'Calculez la somme des éléments d’un tableau d’entiers.',
      solution: 'Accumulez chaque élément dans une variable `total`.',
      competencyCodes: ['DEV-LOOPS'],
    },
    {
      id: 'pitfall-off-by-one',
      kind: 'PITFALL',
      title: 'L’indice de fin',
      content: 'Les apprenants écrivent souvent `i <= tab.length`.',
      competencyCodes: [],
    },
  ],
});

const issuesOf = (input: unknown) =>
  CourseMaterialSchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('CourseMaterialSchema', () => {
  it('accepts a valid course material', () => {
    expect(CourseMaterialSchema.safeParse(validMaterial()).success).toBe(true);
  });

  it('accepts a section content of exactly the maximum length', () => {
    const material = validMaterial();
    material.sections[0] = {
      ...material.sections[0]!,
      content: 'a'.repeat(SECTION_CONTENT_MAX_LENGTH),
    };

    expect(CourseMaterialSchema.safeParse(material).success).toBe(true);
  });

  it('rejects a section content one character over the maximum', () => {
    const material = validMaterial();
    material.sections[0] = {
      ...material.sections[0]!,
      content: 'a'.repeat(SECTION_CONTENT_MAX_LENGTH + 1),
    };

    expect(issuesOf(material)).toEqual(['sections.0.content']);
  });

  it('rejects a section of an unknown kind', () => {
    const material = {
      ...validMaterial(),
      sections: [{ ...validMaterial().sections[2], kind: 'NOTE' }],
    };

    expect(issuesOf(material)).toEqual(['sections.0.kind']);
  });

  it('rejects a concept section without its notion', () => {
    const withoutNotion = { ...validMaterial().sections[0], notion: undefined };

    expect(issuesOf({ ...validMaterial(), sections: [withoutNotion] })).toEqual([
      'sections.0.notion',
    ]);
  });

  it('rejects an exercise difficulty outside 1 to 3', () => {
    const material = validMaterial();
    material.sections[1] = { ...material.sections[1]!, difficulty: 4 } as never;

    expect(issuesOf(material)).toEqual(['sections.1.difficulty']);
  });

  it('rejects two sections with the same id', () => {
    const material = validMaterial();
    material.sections[2] = { ...material.sections[2]!, id: 'concept-for' };

    expect(issuesOf(material)).toEqual(['sections.2.id']);
  });

  it('rejects a blank content', () => {
    const material = validMaterial();
    material.sections[2] = { ...material.sections[2]!, content: '   ' };

    expect(issuesOf(material)).toEqual(['sections.2.content']);
  });

  it('rejects a malformed competency code', () => {
    // Zod still runs the cross-field checks after a format error: the malformed code belongs to no
    // training, and the sections that cited DEV-LOOPS no longer refer to a material competency.
    expect(issuesOf({ ...validMaterial(), targetCompetencies: ['loops'] })).toEqual([
      'targetCompetencies.0',
      'targetCompetencies.0',
      'sections.0.competencyCodes.0',
      'sections.1.competencyCodes.0',
    ]);
  });

  it('rejects a material without any section', () => {
    expect(issuesOf({ ...validMaterial(), sections: [] })).toEqual(['sections']);
  });

  it('rejects a material without any objective', () => {
    expect(issuesOf({ ...validMaterial(), objectives: [] })).toEqual(['objectives']);
  });

  it('rejects an owner that is not an organization code', () => {
    expect(issuesOf({ ...validMaterial(), owner: 'Jean Dupont' })).toEqual(['owner']);
  });

  it('rejects an unknown training', () => {
    expect(issuesOf({ ...validMaterial(), trainingCode: 'SEC' })).toEqual(['trainingCode']);
  });

  it('rejects a competency listed twice', () => {
    expect(
      issuesOf({ ...validMaterial(), targetCompetencies: ['DEV-LOOPS', 'DEV-LOOPS'] }),
    ).toEqual(['targetCompetencies']);
  });

  it('rejects a competency that is both a target and a prerequisite', () => {
    expect(
      issuesOf({ ...validMaterial(), prerequisiteCompetencies: ['DEV-VARIABLES', 'DEV-LOOPS'] }),
    ).toEqual(['prerequisiteCompetencies.1']);
  });

  it('rejects an exercise without its solution', () => {
    const withoutSolution = { ...validMaterial().sections[1], solution: undefined };

    expect(issuesOf({ ...validMaterial(), sections: [withoutSolution] })).toEqual([
      'sections.0.solution',
    ]);
  });

  it('rejects an exercise lasting 0 min', () => {
    const material = validMaterial();
    material.sections[1] = { ...material.sections[1]!, durationMin: 0 } as never;

    expect(issuesOf(material)).toEqual(['sections.1.durationMin']);
  });

  it('rejects an unknown key, so that a misspelt field is not silently dropped', () => {
    expect(issuesOf({ ...validMaterial(), objective: ['typo'] })).toEqual(['']);
  });

  it('returns texts without surrounding spaces', () => {
    const parsed = CourseMaterialSchema.parse({ ...validMaterial(), title: '  Les boucles  ' });

    expect(parsed.title).toBe('Les boucles');
  });

  it('rejects an unknown template version', () => {
    expect(issuesOf({ ...validMaterial(), templateVersion: '2.0' })).toEqual(['templateVersion']);
  });

  it('rejects a competency of another training', () => {
    expect(
      issuesOf({
        ...validMaterial(),
        targetCompetencies: ['DEV-LOOPS', 'NET-VLAN'],
        prerequisiteCompetencies: ['NET-ETHERNET'],
      }),
    ).toEqual(['targetCompetencies.1', 'prerequisiteCompetencies.0']);
  });

  it('rejects a section competency that the material neither targets nor assumes', () => {
    const material = validMaterial();
    material.sections[0] = { ...material.sections[0]!, competencyCodes: ['DEV-ARRAYS'] };

    expect(issuesOf(material)).toEqual(['sections.0.competencyCodes.0']);
  });
});
