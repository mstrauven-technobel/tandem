// The trainer's generations read again (n° 26): the home page lists them, the result page shows
// one after a reload. Read only; another trainer's generation is never listed nor found (A01).
import type { Prisma, PrismaClient } from '@tandem/db';
import {
  type GenerationDetail,
  type GenerationSummary,
  LessonPlanProposalSchema,
  type ReferenceDocumentCitations,
  GeneratedTeachingMethodSchema,
} from '@tandem/schemas';
import { generationChanges } from '../domain/generation-changes.js';
import {
  storedLessonPlanSettings,
  storedRemainingErrors,
  storedRequest,
} from './generation-json-columns.js';

const headerFields = {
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

interface StoredHeader {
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

function header(stored: StoredHeader) {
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

export class ReadGenerations {
  constructor(private readonly prisma: PrismaClient) {}

  /** Most recent first. A rejected generation was replaced: it is not shown again. */
  async list(trainerId: string): Promise<GenerationSummary[]> {
    return this.summaries({ trainerId, status: { not: 'REJECTED' } });
  }

  /**
   * The generations that cite a reference document, shown before its deletion (ADR-0005): the
   * trainer's own in full, the others' as a number only (nothing of their work is revealed).
   */
  async citing(trainerId: string, documentId: string): Promise<ReferenceDocumentCitations> {
    const cites = { documentSources: { some: { referenceDocumentId: documentId } } };
    const [generations, otherTrainerCount] = await Promise.all([
      this.summaries({ trainerId, status: { not: 'REJECTED' }, ...cites }),
      this.prisma.generation.count({
        where: { trainerId: { not: trainerId }, status: { not: 'REJECTED' }, ...cites },
      }),
    ]);
    return { generations, otherTrainerCount };
  }

  private async summaries(where: Prisma.GenerationWhereInput): Promise<GenerationSummary[]> {
    const rows = await this.prisma.generation.findMany({
      where,
      select: headerFields,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      ...header(row),
      kind: row.kind,
      remainingErrorCount: storedRemainingErrors(row.remainingErrors).length,
    }));
  }

  /** Null when not found, another trainer's or of a kind not shown in V1: all answer 404. */
  async findOne(trainerId: string, generationId: string): Promise<GenerationDetail | null> {
    const row = await this.prisma.generation.findFirst({
      where: { id: generationId, trainerId },
      select: { ...headerFields, content: true },
    });
    if (!row) return null;
    const remainingErrors = storedRemainingErrors(row.remainingErrors);
    switch (row.kind) {
      case 'LESSON_PLAN':
        return {
          ...header(row),
          kind: 'LESSON_PLAN',
          lessonPlan: {
            generationId,
            proposal: LessonPlanProposalSchema.parse(row.content),
            settings: storedLessonPlanSettings(row.settings),
            remainingErrors,
          },
        };
      case 'TEACHING_METHOD':
        return {
          ...header(row),
          kind: 'TEACHING_METHOD',
          teachingMethod: {
            generationId,
            proposal: GeneratedTeachingMethodSchema.parse(row.content),
            remainingErrors,
          },
        };
      default:
        return null;
    }
  }
}
