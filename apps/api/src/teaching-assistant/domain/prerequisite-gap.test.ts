import { describe, expect, it } from 'vitest';
import { detectPrerequisiteGaps, type PrerequisitePair } from './prerequisite-gap.js';

const levels = (counts: { 0?: number; 1?: number; 2?: number; 3?: number; unknown?: number }) => ({
  '0': counts[0] ?? 0,
  '1': counts[1] ?? 0,
  '2': counts[2] ?? 0,
  '3': counts[3] ?? 0,
  unknown: counts.unknown ?? 0,
});

const loops = { code: 'DEV-LOOPS', levels: levels({ 0: 10 }) };
const loopsRequireVariables: PrerequisitePair = {
  competencyCode: 'DEV-LOOPS',
  prerequisiteCode: 'DEV-VARIABLES',
};

describe('detectPrerequisiteGaps', () => {
  it('counts the learners below level 2 as lacking the prerequisite (CA8)', () => {
    const variables = { code: 'DEV-VARIABLES', levels: levels({ 0: 1, 1: 2, 2: 4, 3: 3 }) };

    expect(detectPrerequisiteGaps([loops, variables], [loopsRequireVariables])).toEqual([
      { competencyCode: 'DEV-VARIABLES', learnerCount: 3, unknownCount: 0 },
    ]);
  });

  it('reports no gap when every learner has level 2 or more', () => {
    const variables = { code: 'DEV-VARIABLES', levels: levels({ 2: 6, 3: 4 }) };

    expect(detectPrerequisiteGaps([loops, variables], [loopsRequireVariables])).toEqual([]);
  });

  it('counts the unknown levels apart, as neither a gap nor acquired', () => {
    const variables = { code: 'DEV-VARIABLES', levels: levels({ 1: 2, 2: 5, unknown: 3 }) };

    expect(detectPrerequisiteGaps([loops, variables], [loopsRequireVariables])).toEqual([
      { competencyCode: 'DEV-VARIABLES', learnerCount: 2, unknownCount: 3 },
    ]);
  });

  it('reports a prerequisite whose level is unknown for the whole group, without learners lacking it', () => {
    const variables = { code: 'DEV-VARIABLES', levels: levels({ unknown: 10 }) };

    expect(detectPrerequisiteGaps([loops, variables], [loopsRequireVariables])).toEqual([
      { competencyCode: 'DEV-VARIABLES', learnerCount: 0, unknownCount: 10 },
    ]);
  });

  it('ignores a competency of the profile that no other competency of the profile requires', () => {
    // DEV-LOOPS is at level 0 for everyone, but nothing in the profile requires it.
    const variables = { code: 'DEV-VARIABLES', levels: levels({ 2: 10 }) };

    expect(detectPrerequisiteGaps([loops, variables], [loopsRequireVariables])).toEqual([]);
  });

  it('ignores a prerequisite pair whose competency is not in the profile', () => {
    const variables = { code: 'DEV-VARIABLES', levels: levels({ 0: 10 }) };

    expect(detectPrerequisiteGaps([variables], [loopsRequireVariables])).toEqual([]);
  });

  it('sorts the gaps by competency code', () => {
    const functions = { code: 'DEV-FUNCTIONS', levels: levels({ 0: 10 }) };
    const variables = { code: 'DEV-VARIABLES', levels: levels({ 1: 10 }) };
    const conditions = { code: 'DEV-CONDITIONS', levels: levels({ 1: 10 }) };

    const gaps = detectPrerequisiteGaps(
      [functions, variables, conditions],
      [
        { competencyCode: 'DEV-FUNCTIONS', prerequisiteCode: 'DEV-VARIABLES' },
        { competencyCode: 'DEV-FUNCTIONS', prerequisiteCode: 'DEV-CONDITIONS' },
      ],
    );

    expect(gaps.map((gap) => gap.competencyCode)).toEqual(['DEV-CONDITIONS', 'DEV-VARIABLES']);
  });

  it('reports nothing without prerequisite pairs', () => {
    expect(detectPrerequisiteGaps([loops], [])).toEqual([]);
  });
});
