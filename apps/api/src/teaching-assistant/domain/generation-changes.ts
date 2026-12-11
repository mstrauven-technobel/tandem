// What changed since a generation was made (CA9, ADR-0003): a cited course material or the group
// profile now has a newer version. Computed when read, from the versions stored with the
// generation: nothing to keep up to date when a material or a profile changes.
import type { GenerationChanges, OutdatedMaterial } from '@tandem/schemas';

export interface CitedMaterialVersion {
  materialId: string;
  title: string;
  version: number;
  currentVersion: number;
}

export interface CitedProfileVersion {
  /** The version the generation was built from: null without a group. */
  citedVersion: number | null;
  /** The group's version now: null without a group, or once it is purged. */
  currentVersion: number | null;
}

export function generationChanges(
  materials: readonly CitedMaterialVersion[],
  profile: CitedProfileVersion,
): GenerationChanges {
  // One line per material: the newest version cited, should a generation cite two of them.
  const newest = new Map<string, CitedMaterialVersion>();
  for (const material of materials) {
    const known = newest.get(material.materialId);
    if (!known || material.version > known.version) newest.set(material.materialId, material);
  }
  const outdated: OutdatedMaterial[] = [...newest.values()]
    .filter(({ version, currentVersion }) => version < currentVersion)
    .map(({ materialId, title, version, currentVersion }) => ({
      materialId,
      title,
      citedVersion: version,
      currentVersion,
    }))
    .sort((a, b) => a.title.localeCompare(b.title, 'fr'));

  const { citedVersion, currentVersion } = profile;
  return {
    materials: outdated,
    profile:
      citedVersion !== null && currentVersion !== null && currentVersion > citedVersion
        ? { citedVersion, currentVersion }
        : null,
  };
}
