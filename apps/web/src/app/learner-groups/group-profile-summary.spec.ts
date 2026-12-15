import { describe, expect, it } from 'vitest';
import { provideDates } from '../shared/dates';
import { emptyGroupProfileModel, type GroupProfileModel, withPrefill } from './group-profile-model';
import {
  competencySummary,
  groupLabel,
  purgeDay,
  sectionHeader,
  sectionProblems,
  sectionSummaries,
} from './group-profile-summary';

/** 12 learners, every total right, as the "Renforcement" persona prefills them. */
const validModel = (): GroupProfileModel => ({
  ...withPrefill(
    { ...emptyGroupProfileModel(), trainingCode: 'DEV', endDate: '2027-03-26' },
    {
      size: 12,
      backgrounds: [
        { sector: 'IT', count: 10 },
        { sector: 'OTHER', count: 2 },
      ],
      experience: [
        { range: '0-2', count: 4 },
        { range: '3-5', count: 3 },
        { range: '6-10', count: 3 },
        { range: '11+', count: 2 },
      ],
      competencies: [
        { code: 'DEV-SIGNALS', levels: { '0': 7, '1': 4, '2': 1, '3': 0, unknown: 0 } },
        { code: 'DEV-FUNCTIONS', levels: { '0': 0, '1': 1, '2': 5, '3': 6, unknown: 0 } },
        { code: 'DEV-ARRAYS', levels: { '0': 0, '1': 1, '2': 5, '3': 6, unknown: 0 } },
      ],
    },
  ),
  participation: 'MEDIUM',
});

const labelOf = new Map([
  ['DEV-SIGNALS', 'Signaux'],
  ['DEV-FUNCTIONS', 'Fonctions'],
  ['DEV-ARRAYS', 'Tableaux'],
]);

describe('sectionSummaries', () => {
  it('sums up each section in one line', () => {
    const model = validModel();
    model.softSkills.AUTONOMY = 5;

    const summaries = sectionSummaries(model, competencySummary(model, labelOf, ['DEV-SIGNALS']));

    expect(summaries).toEqual({
      sizeAndParticipation: '12 apprenants · participation moyenne',
      backgrounds: 'Informatique 10 · Autres 2',
      experience: '0 à 2 ans 4 · 3 à 5 ans 3 · 6 à 10 ans 3 · 11 ans et plus 2',
      competencies: 'Signaux (visée) · Fonctions, Tableaux (prérequis)',
      softSkills: 'Autonomie 5',
    });
  });

  it('says what is still to enter', () => {
    const model = { ...emptyGroupProfileModel(), size: 8 };

    const summaries = sectionSummaries(model, '');

    expect(summaries.sizeAndParticipation).toBe('8 apprenants · participation à choisir');
    expect(summaries.backgrounds).toBe('À saisir');
    expect(summaries.softSkills).toBe('Aucune : à saisir si vous les connaissez');
  });
});

describe('competencySummary', () => {
  it('lists the competencies without roles when the ticked ones are not known', () => {
    expect(competencySummary(validModel(), labelOf)).toBe('Signaux · Fonctions · Tableaux');
  });
});

describe('sectionHeader', () => {
  it('shows the problem of a section rather than its summary', () => {
    const model = { ...validModel(), participation: '' as const };
    const summaries = sectionSummaries(model, '');

    expect(sectionHeader('sizeAndParticipation', sectionProblems(model), summaries)).toBe(
      'Participation à choisir',
    );
    expect(sectionHeader('backgrounds', sectionProblems(model), summaries)).toBe(
      'Informatique 10 · Autres 2',
    );
    expect(sectionHeader('sources', {}, summaries)).toBe('Formateur');
  });
});

describe('sectionProblems', () => {
  it('finds nothing in a valid profile', () => {
    expect(sectionProblems(validModel())).toEqual({});
  });

  it('shows a size out of bounds, and the totals it breaks', () => {
    const model = { ...validModel(), size: 4 };

    expect(sectionProblems(model)).toEqual({
      sizeAndParticipation: '4 apprenants : de 5 à 50',
      backgrounds: 'Total 12 / 4',
      experience: 'Total 12 / 4',
      competencies: 'Le total de chaque compétence doit faire 4',
    });
  });

  it('asks for the participation', () => {
    expect(sectionProblems({ ...validModel(), participation: '' })).toEqual({
      sizeAndParticipation: 'Participation à choisir',
    });
  });

  it('sends a sector of one learner to « Autres », and refuses a soft skill of one', () => {
    const model = validModel();
    model.backgrounds.IT = 9;
    model.backgrounds.HEALTH_CARE = 1;
    model.softSkills.CURIOSITY = 1;

    expect(sectionProblems(model)).toEqual({
      backgrounds: 'Moins de 2 apprenants dans un secteur : comptez-les dans « Autres »',
      softSkills: '0, ou de 2 à 12 apprenants',
    });
  });

  it('shows every wrong total at once, even while the sectors are empty', () => {
    const model = validModel();
    model.backgrounds = { ...model.backgrounds, IT: 0, OTHER: 0 };
    model.competencies[0].levels['0'] = 0;

    expect(sectionProblems(model)).toEqual({
      backgrounds: 'Total 0 / 12',
      competencies: 'Le total de chaque compétence doit faire 12',
    });
  });

  it('says when a count is empty rather than showing a wrong total', () => {
    const model = validModel();
    model.experience['0-2'] = Number.NaN;

    expect(sectionProblems(model)).toEqual({
      experience: 'Un effectif est vide ou n’est pas un nombre entier',
    });
  });
});

describe('purgeDay', () => {
  it('is the end of the session plus 3 months', () => {
    expect(purgeDay('2027-03-26')).toBe('2027-06-26');
  });

  it('is empty until the end date is entered', () => {
    expect(purgeDay('')).toBe('');
  });
});

describe('groupLabel', () => {
  it('names a group by its size and its end date', () => {
    provideDates(); // registers the locale data of fr-BE, as for the app
    const group = { profile: { size: 12 }, endDate: '2027-03-01' } as Parameters<
      typeof groupLabel
    >[0];

    expect(groupLabel(group, 'fr-BE')).toBe('Groupe de 12 apprenants, fin le 01/03/2027');
  });
});
