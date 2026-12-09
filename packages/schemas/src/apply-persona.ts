// Prefill of a group profile from a persona (ADR-0003, revision of 2026-12-09). A pure function,
// called by the front: the API only receives and validates what the trainer saves.
import type { CompetencyCode } from './common.js';
import type { Competency } from './competency.js';
import {
  type GroupDescription,
  type GroupPersona,
  MINORITY_THRESHOLD,
  PERCENT,
  type Sector,
} from './group-profile.js';

/** What a persona prefills: the trainer still enters the training, participation and soft skills. */
export type PersonaPrefill = Pick<
  GroupDescription,
  'size' | 'experience' | 'backgrounds' | 'competencies'
>;

type LevelShares = GroupPersona['levels']['target'];

/**
 * Turns percentages into counts that add up to exactly `size`, by the largest remainder method:
 * each share first gets the whole part of its count, then the learners left go one by one to the
 * largest remainders. On a tie, the first share in the list wins, so the result never varies.
 * Integer arithmetic only: no floating-point rounding error.
 */
export function toCounts(shares: readonly number[], size: number): number[] {
  const counts = shares.map((share) => Math.floor((share * size) / PERCENT));
  const remainders = shares.map((share, index) => ({ index, remainder: (share * size) % PERCENT }));
  const left = size - counts.reduce((total, count) => total + count, 0);

  // Array.prototype.sort is stable: on equal remainders, the original order is kept.
  remainders
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, left)
    .forEach(({ index }) => {
      counts[index]! += 1;
    });
  return counts;
}

function toLevels(
  shares: LevelShares,
  size: number,
): GroupDescription['competencies'][number]['levels'] {
  const [level0, level1, level2, level3] = toCounts(
    [shares['0'], shares['1'], shares['2'], shares['3']],
    size,
  );
  return { '0': level0!, '1': level1!, '2': level2!, '3': level3!, unknown: 0 };
}

/**
 * A sector of fewer than MINORITY_THRESHOLD learners could identify them once the trainer has the
 * real group in front of them: it goes to OTHER, as the schema requires.
 */
function toBackgrounds(persona: GroupPersona, size: number): GroupDescription['backgrounds'] {
  const counts = toCounts(
    persona.backgrounds.map((background) => background.share),
    size,
  );
  const shown: { sector: Sector; count: number }[] = [];
  let other = 0;
  persona.backgrounds.forEach(({ sector }, index) => {
    const count = counts[index]!;
    if (sector === 'OTHER' || count < MINORITY_THRESHOLD) other += count;
    else shown.push({ sector, count });
  });
  return other > 0 ? [...shown, { sector: 'OTHER', count: other }] : shown;
}

/**
 * The competencies the trainer targets, then their direct prerequisites that are not targeted
 * themselves. Indirect prerequisites are left out: they would bring the whole chain back, down to
 * the first competency of the training.
 */
function toCompetencies(
  persona: GroupPersona,
  size: number,
  targetCodes: readonly CompetencyCode[],
  competencies: readonly Pick<Competency, 'code' | 'prerequisites'>[],
): GroupDescription['competencies'] {
  const prerequisitesOf = new Map(competencies.map((c) => [c.code, c.prerequisites]));
  const prerequisiteCodes = new Set<CompetencyCode>();
  // A code ticked twice is still one competency: the schema refuses duplicates.
  const targets = [...new Set(targetCodes)];
  for (const code of targets) {
    const prerequisites = prerequisitesOf.get(code);
    if (prerequisites === undefined) throw new Error(`Unknown competency ${code}`);
    for (const prerequisite of prerequisites) {
      if (!targets.includes(prerequisite)) prerequisiteCodes.add(prerequisite);
    }
  }

  const target = toLevels(persona.levels.target, size);
  const prerequisite = toLevels(persona.levels.prerequisites, size);
  return [
    ...targets.map((code) => ({ code, levels: { ...target } })),
    ...[...prerequisiteCodes].map((code) => ({ code, levels: { ...prerequisite } })),
  ];
}

/**
 * Prefills a group profile from a persona, scaled to the real size of the group. A sector, range or
 * level that rounds to nobody is left out of lists (a count is positive) and kept at 0 in levels.
 * The trainer then adjusts everything: the saved profile is the trainer's input (ADR-0003).
 */
export function applyPersona(
  persona: GroupPersona,
  size: number,
  targetCodes: readonly CompetencyCode[],
  competencies: readonly Pick<Competency, 'code' | 'prerequisites'>[],
): PersonaPrefill {
  const experienceCounts = toCounts(
    persona.experience.map((experience) => experience.share),
    size,
  );
  return {
    size,
    experience: persona.experience
      .map(({ range }, index) => ({ range, count: experienceCounts[index]! }))
      .filter((experience) => experience.count > 0),
    backgrounds: toBackgrounds(persona, size),
    competencies: toCompetencies(persona, size, targetCodes, competencies),
  };
}
