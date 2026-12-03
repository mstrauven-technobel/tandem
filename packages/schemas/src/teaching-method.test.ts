import { describe, expect, it } from 'vitest';
import { TeachingMethodSchema, type TeachingMethod } from './teaching-method.js';

const validMethod = (): TeachingMethod => ({
  code: 'ROLE_PLAY',
  name: 'Jeu de rôle',
  principle: 'Les apprenants jouent une situation métier pour découvrir une notion.',
  goals: ['INTRODUCE_NOTION', 'ENGAGE_PASSIVE_GROUP'],
  suitedFor: {
    participation: ['LOW', 'MEDIUM'],
    groupSize: { min: 6, max: 16 },
    heterogeneity: ['MEDIUM', 'HIGH'],
  },
  steps: [
    { description: 'Présenter la situation et les rôles', durationMin: 5 },
    { description: 'Jouer la scène en sous-groupes', durationMin: 20 },
    { description: 'Débriefer et relier à la notion', durationMin: 10 },
  ],
  typicalDurationMin: { min: 30, max: 45 },
  materials: ['Cartes de rôle'],
  variants: ['Scène jouée devant le groupe par deux volontaires'],
  guidedVersion: {
    steps: [{ description: 'Distribuer des cartes de rôle déjà rédigées', durationMin: 5 }],
    pitfalls: ['Ne pas désigner un apprenant qui refuse de jouer'],
  },
  source: { reference: 'Fiche interne Technobel, version de démonstration' },
});

const issuesOf = (input: unknown) =>
  TeachingMethodSchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('TeachingMethodSchema', () => {
  it('accepts a valid teaching method', () => {
    expect(TeachingMethodSchema.safeParse(validMethod()).success).toBe(true);
  });

  it('accepts a range where min equals max', () => {
    const method = { ...validMethod(), typicalDurationMin: { min: 30, max: 30 } };

    expect(TeachingMethodSchema.safeParse(method).success).toBe(true);
  });

  it('rejects a range where min exceeds max', () => {
    const method = { ...validMethod(), typicalDurationMin: { min: 46, max: 45 } };

    expect(issuesOf(method)).toEqual(['typicalDurationMin.min']);
  });

  it('rejects a method without any goal', () => {
    expect(issuesOf({ ...validMethod(), goals: [] })).toEqual(['goals']);
  });

  it('rejects an unknown goal', () => {
    expect(issuesOf({ ...validMethod(), goals: ['ENTERTAIN'] })).toEqual(['goals.0']);
  });

  it('rejects a guided version without steps', () => {
    const method = { ...validMethod(), guidedVersion: { steps: [], pitfalls: [] } };

    expect(issuesOf(method)).toEqual(['guidedVersion.steps']);
  });

  it('rejects a source without a reference', () => {
    expect(issuesOf({ ...validMethod(), source: { reference: '' } })).toEqual(['source.reference']);
  });

  it('rejects a group size where min exceeds max', () => {
    const method = validMethod();
    method.suitedFor = { ...method.suitedFor, groupSize: { min: 17, max: 16 } };

    expect(issuesOf(method)).toEqual(['suitedFor.groupSize.min']);
  });

  it('rejects a goal listed twice', () => {
    expect(issuesOf({ ...validMethod(), goals: ['REVIEW', 'REVIEW'] })).toEqual(['goals']);
  });

  it('rejects a javascript: url, which would run code when shown as a link', () => {
    const method = { ...validMethod(), source: { reference: 'Livre', url: 'javascript:alert(1)' } };

    expect(issuesOf(method)).toEqual(['source.url']);
  });

  it('accepts an https url', () => {
    const method = {
      ...validMethod(),
      source: { reference: 'Livre', url: 'https://example.org/role-play' },
    };

    expect(TeachingMethodSchema.safeParse(method).success).toBe(true);
  });

  it('rejects a misspelt key instead of dropping it', () => {
    const method = { ...validMethod(), source: { reference: 'Livre', URL: 'https://example.org' } };

    expect(issuesOf(method)).toEqual(['source']);
  });

  it('rejects a source url that is not a url', () => {
    const method = { ...validMethod(), source: { reference: 'Livre', url: 'not a url' } };

    expect(issuesOf(method)).toEqual(['source.url']);
  });

  it('bounds what the card sends to the LLM: item length and number of steps', () => {
    const method = validMethod();
    method.variants = ['x'.repeat(201)];
    method.steps = Array.from({ length: 11 }, () => ({ description: 'Étape', durationMin: 5 }));

    expect(issuesOf(method)).toEqual(['steps', 'variants.0']);
  });
});
