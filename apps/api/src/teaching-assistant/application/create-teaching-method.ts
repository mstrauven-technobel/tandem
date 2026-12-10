// A teaching method card, from the trainer's request to the stored generation (CA1, ADR-0006):
// check what the trainer may use (A01), gather the context (profiles, excerpts, cards), generate
// with corrections, then save the generation and the sources it really cites, waiting for the
// trainer's validation. Prisma is used directly for the generations, without a port (ADR-0007).
import type { PrismaClient } from '@tandem/db';
import {
  toGroupPromptContext,
  toTrainerPromptContext,
  type GenerationSource,
  type GroupProfile,
  type RemainingError,
  type TeachingMethodProposal,
  type TeachingMethodRequest,
} from '@tandem/schemas';
import type { TeachingMethodFilter, VectorStore } from '@tandem/vector-store';
import type { CompetenciesService } from '../../competencies/competencies.service.js';
import type { CourseMaterialsService } from '../../course-materials/course-materials.service.js';
import type { LearnerGroupsService } from '../../learner-groups/learner-groups.service.js';
import type { TrainersService } from '../../trainers/trainers.service.js';
import { isSameSource } from '../domain/generation-sources.js';
import { detectPrerequisiteGaps, type PrerequisiteGap } from '../domain/prerequisite-gap.js';
import type { DocumentExcerpt, MaterialExcerpt } from './build-teaching-method-prompt.js';
import type { GenerateTeachingMethod } from './generate-teaching-method.js';

/** How many excerpts and cards the LLM receives: enough to choose, little enough to stay focused. */
const CONTEXT_LIMITS = { sections: 6, documentChunks: 3, methods: 3 } as const;

export type CreateTeachingMethodResult =
  | {
      status: 'CREATED';
      generationId: string;
      proposal: TeachingMethodProposal;
      remainingErrors: RemainingError[];
    }
  /** Same answer for "does not exist" and "not yours": nothing is learnt of the others (A01). */
  | { status: 'TRAINING_NOT_TAUGHT' | 'GROUP_NOT_FOUND' | 'DOCUMENT_NOT_FOUND' }
  /** Nothing to build a sourced card on: the LLM is not called (no cost for an empty answer). */
  | { status: 'NO_METHOD' | 'NO_EXCERPT' };

export class CreateTeachingMethod {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly trainers: TrainersService,
    private readonly groups: LearnerGroupsService,
    private readonly materials: CourseMaterialsService,
    private readonly competencies: CompetenciesService,
    private readonly vectorStore: VectorStore,
    private readonly generate: GenerateTeachingMethod,
  ) {}

  /**
   * @param trainerId From the session only, never from the request (A01).
   * @throws LlmProviderError if the LLM cannot give a proposal: nothing is saved.
   */
  async execute(
    trainerId: string,
    request: TeachingMethodRequest,
  ): Promise<CreateTeachingMethodResult> {
    const trainer = await this.trainers.findProfile(trainerId);
    if (!trainer?.trainings.includes(request.trainingCode)) {
      return { status: 'TRAINING_NOT_TAUGHT' };
    }

    let profile: GroupProfile | null = null;
    if (request.groupId !== undefined) {
      const group = await this.groups.findForTrainer(trainerId, request.groupId);
      // A group of another training would describe other learners: treated as not found.
      if (group?.profile.trainingCode !== request.trainingCode)
        return { status: 'GROUP_NOT_FOUND' };
      profile = group.profile;
    }

    if (
      request.referenceDocumentId !== undefined &&
      !(await this.materials.isCitableDocument(request.referenceDocumentId, request.trainingCode))
    ) {
      return { status: 'DOCUMENT_NOT_FOUND' };
    }

    const materialExcerpts = await this.searchSections(request);
    const documentExcerpts = await this.searchDocument(request);
    if (materialExcerpts.length === 0 && documentExcerpts.length === 0) {
      return { status: 'NO_EXCERPT' };
    }

    const excluded = new Set(trainer.excludedMethods.map(({ methodCode }) => methodCode));
    const methods = (
      await this.vectorStore.searchTeachingMethods(
        request.notion,
        methodFilter(profile),
        // The excluded cards are dropped afterwards: ask for that many more.
        CONTEXT_LIMITS.methods + excluded.size,
      )
    )
      .map(({ method }) => method)
      .filter((method) => !excluded.has(method.code))
      .slice(0, CONTEXT_LIMITS.methods);
    if (methods.length === 0) return { status: 'NO_METHOD' };

    const { proposal, remainingErrors, corrections, providedSources } = await this.generate.execute(
      {
        notion: request.notion,
        durationMin: request.durationMin,
        trainer: toTrainerPromptContext(trainer),
        group: profile === null ? null : toGroupPromptContext(profile),
        prerequisiteGaps: await this.prerequisiteGaps(profile),
        methods,
        materialExcerpts,
        documentExcerpts,
      },
    );

    const generation = await this.prisma.generation.create({
      data: {
        trainerId,
        kind: 'TEACHING_METHOD',
        groupId: profile?.groupId ?? null,
        groupProfileVersion: profile?.version ?? null,
        settings: toStoredSettings(request),
        content: proposal,
        valid: remainingErrors.length === 0,
        attempts: corrections,
        remainingErrors,
        reviewNotes: [], // No LLM judge in V1 (ADR-0006, revision of 2026-12-09).
        ...sourceRows(citedSources(proposal), providedSources),
      },
      select: { id: true },
    });

    return { status: 'CREATED', generationId: generation.id, proposal, remainingErrors };
  }

  /** Without a group, no gap: the card stays standard (ADR-0003, ADR-0011). */
  private async prerequisiteGaps(profile: GroupProfile | null): Promise<PrerequisiteGap[]> {
    if (profile === null) return [];
    const pairs = await this.competencies.findPrerequisitePairs(
      profile.competencies.map((competency) => competency.code),
    );
    return detectPrerequisiteGaps(profile.competencies, pairs);
  }

  /** The closest sections of the training, in their current version only (CA7). */
  private async searchSections(request: TeachingMethodRequest): Promise<MaterialExcerpt[]> {
    const results = await this.vectorStore.searchSections(
      request.notion,
      { trainingCode: request.trainingCode },
      CONTEXT_LIMITS.sections,
    );
    const current = await this.materials.currentVersions(results.map((r) => r.materialId));
    return results
      .filter((result) => current.get(result.materialId) === result.version)
      .map(({ materialId, version, sectionId, content }) => ({
        materialId,
        version,
        sectionId,
        content,
      }));
  }

  private async searchDocument(request: TeachingMethodRequest): Promise<DocumentExcerpt[]> {
    if (request.referenceDocumentId === undefined) return [];
    const results = await this.vectorStore.searchReferenceChunks(
      request.notion,
      { trainingCode: request.trainingCode, documentId: request.referenceDocumentId },
      CONTEXT_LIMITS.documentChunks,
    );
    return results.map(({ documentId, page, content }) => ({ documentId, page, content }));
  }
}

/** With a group, only the cards suited to its participation and size (ADR-0004, `suitedFor`). */
function methodFilter(profile: GroupProfile | null): TeachingMethodFilter {
  return profile === null ? {} : { participation: profile.participation, groupSize: profile.size };
}

/**
 * The request as stored, in an allow-list: never the group id. It lives in its own column, which the
 * purge of the group clears; a copy in this JSON would keep the link (data preservation rules).
 */
function toStoredSettings({
  trainingCode,
  notion,
  durationMin,
  referenceDocumentId,
}: TeachingMethodRequest) {
  return { trainingCode, notion, durationMin, referenceDocumentId };
}

function citedSources(proposal: TeachingMethodProposal): GenerationSource[] {
  return [
    ...proposal.justification.sources,
    ...proposal.content.flatMap((section) => section.sources),
  ];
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
