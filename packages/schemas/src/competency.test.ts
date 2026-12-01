import { describe, expect, it } from 'vitest';
import { CompetencySchema, type Competency } from './competency.js';

const validCompetency = (): Competency => ({
  code: 'DEV-LOOPS',
  trainingCode: 'DEV',
  label: 'Utiliser des boucles',
  levelDescriptions: [
    'Ne connaît pas les boucles',
    'Lit une boucle simple',
    'Écrit une boucle seul',
    'Choisit la boucle adaptée et l’explique',
  ],
  prerequisites: ['DEV-VARIABLES'],
});

const issuesOf = (input: unknown) =>
  CompetencySchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('CompetencySchema', () => {
  it('accepts a valid competency', () => {
    expect(CompetencySchema.safeParse(validCompetency()).success).toBe(true);
  });

  it('accepts a competency without prerequisites', () => {
    expect(CompetencySchema.safeParse({ ...validCompetency(), prerequisites: [] }).success).toBe(
      true,
    );
  });

  it('rejects a competency that is its own prerequisite', () => {
    expect(issuesOf({ ...validCompetency(), prerequisites: ['DEV-LOOPS'] })).toEqual([
      'prerequisites',
    ]);
  });

  it('rejects a description list without exactly four levels (0 to 3)', () => {
    const competency = {
      ...validCompetency(),
      levelDescriptions: validCompetency().levelDescriptions.slice(0, 3),
    };

    expect(issuesOf(competency)).toEqual(['levelDescriptions']);
  });

  it('rejects five level descriptions', () => {
    const competency = {
      ...validCompetency(),
      levelDescriptions: [...validCompetency().levelDescriptions, 'Enseigne la notion'],
    };

    expect(issuesOf(competency)).toEqual(['levelDescriptions']);
  });

  it('rejects a code that does not start with its training', () => {
    expect(issuesOf({ ...validCompetency(), code: 'NET-VLAN' })).toEqual(['code']);
  });

  it('rejects a malformed prerequisite code', () => {
    expect(issuesOf({ ...validCompetency(), prerequisites: ['variables'] })).toEqual([
      'prerequisites.0',
    ]);
  });

  it('rejects a prerequisite listed twice', () => {
    expect(
      issuesOf({ ...validCompetency(), prerequisites: ['DEV-VARIABLES', 'DEV-VARIABLES'] }),
    ).toEqual(['prerequisites']);
  });

  it('rejects an unknown training', () => {
    expect(issuesOf({ ...validCompetency(), trainingCode: 'SEC' })).toEqual(['trainingCode']);
  });
});
