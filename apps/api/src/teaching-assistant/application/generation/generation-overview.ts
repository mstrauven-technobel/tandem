// What a generation shows in the list and on its page (n° 26): its request, its dates, and what
// changed since (CA9). Shared by GetGeneration and ListGenerations.
import type { GenerationSummary } from '@tandem/schemas';
import { generationChanges } from '../../domain/generation-changes.js';
import { storedRequest } from './generation-json-columns.js';

/** The columns of the overview, for a Prisma `select`. */
export const overviewFields = {
  id: true,
  kind: true,
  status: true,
  settings: true,
  groupId: true,
  createdAt: true,
  validatedAt: true,
  remainingErrors: true,
  // What changed since (CA9): the versions cited, and the current ones.
  groupProfileVersion: true,
  group: { select: { version: true } },
  materialSources: {
    select: {
      materialVersion: {
        select: {
          version: true,
          material: { select: { id: true, title: true, currentVersion: true } },
        },
      },
    },
  },
} as const;

interface StoredOverview {
  id: string;
  status: GenerationSummary['status'];
  settings: unknown;
  groupId: string | null;
  createdAt: Date;
  validatedAt: Date | null;
  groupProfileVersion: number | null;
  group: { version: number } | null;
  materialSources: {
    materialVersion: {
      version: number;
      material: { id: string; title: string; currentVersion: number };
    };
  }[];
}

export function toGenerationOverview(stored: StoredOverview) {
  const { id, status, settings, groupId, createdAt, validatedAt } = stored;
  return {
    generationId: id,
    status,
    ...storedRequest(settings),
    groupId,
    createdAt: createdAt.toISOString(),
    validatedAt: validatedAt?.toISOString() ?? null,
    changes: generationChanges(
      stored.materialSources.map(({ materialVersion: { version, material } }) => ({
        materialId: material.id,
        title: material.title,
        version,
        currentVersion: material.currentVersion,
      })),
      { citedVersion: stored.groupProfileVersion, currentVersion: stored.group?.version ?? null },
    ),
  };
}
