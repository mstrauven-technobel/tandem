import { describe, expect, it } from 'vitest';
import { applyPersona, toCounts } from './apply-persona.js';
import {
  GroupDescriptionSchema,
  type GroupPersona,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
} from './group-profile.js';

// An extract of the DEV framework: SIGNALS needs FUNCTIONS and ARRAYS, ARRAYS needs LOOPS.
const framework = [
  { code: 'DEV-VARIABLES', prerequisites: [] },
  { code: 'DEV-CONDITIONS', prerequisites: ['DEV-VARIABLES'] },
  { code: 'DEV-LOOPS', prerequisites: ['DEV-VARIABLES', 'DEV-CONDITIONS'] },
  { code: 'DEV-ARRAYS', prerequisites: ['DEV-LOOPS'] },
  { code: 'DEV-FUNCTIONS', prerequisites: ['DEV-VARIABLES'] },
  { code: 'DEV-ANGULAR-SIGNALS', prerequisites: ['DEV-FUNCTIONS', 'DEV-ARRAYS'] },
];

const upskilling = (): GroupPersona => ({
  id: 'upskilling',
  name: 'Renforcement',
  summary: 'Vient apprendre une technologie précise.',
  experience: [
    { range: '0-2', share: 30 },
    { range: '3-5', share: 30 },
    { range: '6-10', share: 25 },
    { range: '11+', share: 15 },
  ],
  backgrounds: [
    { sector: 'IT', share: 80 },
    { sector: 'OTHER', share: 20 },
  ],
  levels: {
    target: { '0': 60, '1': 30, '2': 10, '3': 0 },
    prerequisites: { '0': 0, '1': 10, '2': 40, '3': 50 },
  },
});

describe('toCounts', () => {
  it('gives the learners left to the largest remainders', () => {
    // 30 % and 70 % of 7: 2.1 and 4.9, so 2 and 4, and the last learner goes to 4.9.
    expect(toCounts([30, 70], 7)).toEqual([2, 5]);
  });

  it('breaks a tie by the order of the shares, so the result never varies', () => {
    expect(toCounts([50, 50], 5)).toEqual([3, 2]);
  });

  it('always adds up to the size of the group', () => {
    for (let size = MIN_GROUP_SIZE; size <= MAX_GROUP_SIZE; size++) {
      for (const shares of [
        [25, 25, 25, 25],
        [30, 30, 20, 20],
        [60, 30, 10, 0],
        [33, 33, 34],
      ]) {
        expect(toCounts(shares, size).reduce((total, count) => total + count, 0)).toBe(size);
      }
    }
  });
});

describe('applyPersona', () => {
  it('scales the persona to the size of the group', () => {
    const prefill = applyPersona(upskilling(), 10, ['DEV-FUNCTIONS'], framework);

    expect(prefill).toEqual({
      size: 10,
      experience: [
        { range: '0-2', count: 3 },
        { range: '3-5', count: 3 },
        { range: '6-10', count: 3 },
        { range: '11+', count: 1 },
      ],
      backgrounds: [
        { sector: 'IT', count: 8 },
        { sector: 'OTHER', count: 2 },
      ],
      competencies: [
        { code: 'DEV-FUNCTIONS', levels: { '0': 6, '1': 3, '2': 1, '3': 0, unknown: 0 } },
        { code: 'DEV-VARIABLES', levels: { '0': 0, '1': 1, '2': 4, '3': 5, unknown: 0 } },
      ],
    });
  });

  it('moves a sector of fewer than 2 learners to OTHER, even when the persona has no OTHER', () => {
    const persona = upskilling();
    persona.backgrounds = [
      { sector: 'NO_EXPERIENCE', share: 85 },
      { sector: 'IT', share: 15 },
    ];

    // 8.5 and 1.5 of 10: 9 (first on the tie) and 1, and 1 learner alone could be recognized.
    expect(applyPersona(persona, 10, ['DEV-VARIABLES'], framework).backgrounds).toEqual([
      { sector: 'NO_EXPERIENCE', count: 9 },
      { sector: 'OTHER', count: 1 },
    ]);
  });

  it('leaves the sectors empty when the persona has none: the trainer enters them', () => {
    const persona = { ...upskilling(), backgrounds: [] };

    expect(applyPersona(persona, 10, ['DEV-VARIABLES'], framework).backgrounds).toEqual([]);
  });

  it('leaves out a range that rounds to nobody', () => {
    const persona = upskilling();
    persona.experience = [
      { range: '0-2', share: 90 },
      { range: '3-5', share: 10 },
    ];

    expect(applyPersona(persona, 5, ['DEV-VARIABLES'], framework).experience).toEqual([
      { range: '0-2', count: 5 },
    ]);
  });

  it('adds the direct prerequisites of the target competencies, not the indirect ones', () => {
    const prefill = applyPersona(upskilling(), 10, ['DEV-ANGULAR-SIGNALS'], framework);

    // DEV-LOOPS is a prerequisite of DEV-ARRAYS only: indirect, left out.
    expect(prefill.competencies.map((competency) => competency.code)).toEqual([
      'DEV-ANGULAR-SIGNALS',
      'DEV-FUNCTIONS',
      'DEV-ARRAYS',
    ]);
  });

  it('keeps a competency that is both targeted and a prerequisite as targeted, and lists a shared prerequisite once', () => {
    const prefill = applyPersona(upskilling(), 10, ['DEV-LOOPS', 'DEV-ARRAYS'], framework);
    const levelsOf = (code: string) =>
      prefill.competencies.find((competency) => competency.code === code)?.levels;

    expect(prefill.competencies.map((competency) => competency.code)).toEqual([
      'DEV-LOOPS',
      'DEV-ARRAYS',
      'DEV-VARIABLES',
      'DEV-CONDITIONS',
    ]);
    expect(levelsOf('DEV-LOOPS')).toEqual(levelsOf('DEV-ARRAYS'));
  });

  it('keeps a competency ticked twice only once', () => {
    const prefill = applyPersona(upskilling(), 10, ['DEV-FUNCTIONS', 'DEV-FUNCTIONS'], framework);

    expect(prefill.competencies.map((competency) => competency.code)).toEqual([
      'DEV-FUNCTIONS',
      'DEV-VARIABLES',
    ]);
  });

  it('refuses a target competency that is not in the framework', () => {
    expect(() => applyPersona(upskilling(), 10, ['DEV-UNKNOWN'], framework)).toThrow(
      /Unknown competency DEV-UNKNOWN/,
    );
  });

  it('gives a valid group description once the trainer adds the rest, whatever the size', () => {
    for (let size = MIN_GROUP_SIZE; size <= MAX_GROUP_SIZE; size++) {
      const prefill = applyPersona(upskilling(), size, ['DEV-ANGULAR-SIGNALS'], framework);
      const description = {
        ...prefill,
        trainingCode: 'DEV',
        softSkills: [],
        participation: 'MEDIUM',
      };

      expect(GroupDescriptionSchema.safeParse(description).error?.issues ?? []).toEqual([]);
    }
  });
});
