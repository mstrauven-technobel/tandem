import { describe, expect, it } from 'vitest';
import { generationChanges } from './generation-changes.js';

const loops = { materialId: 'dev-loops', title: 'Les boucles', version: 2, currentVersion: 3 };
const arrays = { materialId: 'dev-arrays', title: 'Les tableaux', version: 1, currentVersion: 1 };
const noGroup = { citedVersion: null, currentVersion: null };

describe('generationChanges', () => {
  it('reports nothing when every version is still current', () => {
    expect(generationChanges([arrays], { citedVersion: 2, currentVersion: 2 })).toEqual({
      materials: [],
      profile: null,
    });
  });

  it('reports a material cited in an older version, with both versions', () => {
    expect(generationChanges([arrays, loops], noGroup).materials).toEqual([
      { materialId: 'dev-loops', title: 'Les boucles', citedVersion: 2, currentVersion: 3 },
    ]);
  });

  it('reports a material once, from the newest version cited', () => {
    const older = { ...loops, version: 1 };

    expect(generationChanges([older, loops, { ...loops, version: 3 }], noGroup).materials).toEqual(
      [],
    );
    expect(generationChanges([older, loops], noGroup).materials).toEqual([
      { materialId: 'dev-loops', title: 'Les boucles', citedVersion: 2, currentVersion: 3 },
    ]);
  });

  it('sorts the materials by title', () => {
    const outdatedArrays = { ...arrays, currentVersion: 2 };

    const titles = generationChanges([outdatedArrays, loops], noGroup).materials.map(
      ({ title }) => title,
    );

    expect(titles).toEqual(['Les boucles', 'Les tableaux']);
  });

  it('reports a group profile changed since', () => {
    expect(generationChanges([], { citedVersion: 1, currentVersion: 3 }).profile).toEqual({
      citedVersion: 1,
      currentVersion: 3,
    });
  });

  it('reports no profile without a group, or once the group is purged', () => {
    expect(generationChanges([], noGroup).profile).toBeNull();
    expect(generationChanges([], { citedVersion: 2, currentVersion: null }).profile).toBeNull();
  });
});
