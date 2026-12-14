// Saving shared by the generations (ADR-0006): one nested create, the same columns and the same
// source rows, so a card and a plan are stored in one way. Prisma is used directly (ADR-0007).
import type { Prisma, PrismaClient } from '@tandem/db';
import type { GenerationSource, GroupProfile, RemainingError } from '@tandem/schemas';
import { isSameSource } from '../../domain/generation-sources.js';

export interface GenerationToSave {
  /** From the session, never from the request (A01). */
  trainerId: string;
  kind: 'TEACHING_METHOD' | 'LESSON_PLAN';
  /** The verified group profile, or `null` for a standard generation. */
  profile: GroupProfile | null;
  /** An allow-list built by `generation-json-columns.ts`: never the group id. */
  settings: Prisma.InputJsonObject;
  content: Prisma.InputJsonObject;
  remainingErrors: RemainingError[];
  corrections: number;
  /** What the generation cites, and what was given to the LLM: only both are kept. */
  citedSources: readonly GenerationSource[];
  providedSources: readonly GenerationSource[];
}

/** @returns The id of the stored generation, waiting for the trainer's validation. */
export async function saveGeneration(
  prisma: PrismaClient,
  generation: GenerationToSave,
): Promise<string> {
  const { id } = await prisma.generation.create({
    data: {
      trainerId: generation.trainerId,
      kind: generation.kind,
      // The group id lives in its own column, which the purge of the group clears.
      groupId: generation.profile?.groupId ?? null,
      groupProfileVersion: generation.profile?.version ?? null,
      settings: generation.settings,
      content: generation.content,
      valid: generation.remainingErrors.length === 0,
      attempts: generation.corrections,
      remainingErrors: generation.remainingErrors,
      reviewNotes: [], // No LLM judge in V1 (ADR-0006, revision of 2026-12-09).
      ...sourceRows(generation.citedSources, generation.providedSources),
    },
    select: { id: true },
  });
  return id;
}

/**
 * The rows of the two source tables (ADR-0006): only what was cited AND given to the LLM. An
 * unknown source stays a remaining error, never a row (it would point to nothing). A material
 * source is a version, not a section: two sections of one version make one row.
 */
function sourceRows(cited: readonly GenerationSource[], provided: readonly GenerationSource[]) {
  const kept = cited.filter((source) => provided.some((given) => isSameSource(source, given)));
  const versions = new Map<string, { materialId: string; version: number }>();
  const pages = new Map<string, { referenceDocumentId: string; page: number }>();
  for (const source of kept) {
    if (source.kind === 'MATERIAL') {
      const { materialId, version } = source;
      versions.set(`${materialId}:${version}`, { materialId, version });
    } else {
      const { documentId, page } = source;
      pages.set(`${documentId}:${page}`, { referenceDocumentId: documentId, page });
    }
  }
  return {
    materialSources: {
      // The version is found by its natural key (material, version), the foreign key of n° 5b.
      create: [...versions.values()].map((materialId_version) => ({
        materialVersion: { connect: { materialId_version } },
      })),
    },
    documentSources: { create: [...pages.values()] },
  };
}
