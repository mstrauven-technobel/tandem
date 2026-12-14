// A teaching method card, from the trainer's request to the stored generation (CA1, ADR-0006):
// check what the trainer may use (A01), gather the context (profiles, excerpts, cards), generate
// with corrections, then save the generation and the sources it really cites, waiting for the
// trainer's validation. Prisma is used directly for the generations, without a port (ADR-0007).
import type { PrismaClient } from '@tandem/db';
import {
  toGroupPromptContext,
  toTrainerPromptContext,
  type GroupProfile,
  type RemainingError,
  type GeneratedTeachingMethod,
  type TeachingMethod,
  type TeachingMethodRequest,
  type Trainer,
} from '@tandem/schemas';
import type { TeachingMethodFilter, VectorStore } from '@tandem/vector-store';
import type { CompetenciesService } from '../../../competencies/competencies.service.js';
import type { CourseMaterialsService } from '../../../course-materials/course-materials.service.js';
import type { LearnerGroupsService } from '../../../learner-groups/learner-groups.service.js';
import type { TrainersService } from '../../../trainers/trainers.service.js';
import { detectPrerequisiteGaps, type PrerequisiteGap } from '../../domain/prerequisite-gap.js';
import { teachingMethodCitedSources } from '../../domain/teaching-method-proposal.js';
import type { DocumentExcerpt } from './build-teaching-method-prompt.js';
import { checkGenerationAccess } from '../generation/check-generation-access.js';
import { saveGeneration } from '../generation/save-generation.js';
import { toStoredTeachingMethodSettings } from '../generation/generation-json-columns.js';
import type {
  GenerateTeachingMethod,
  TeachingMethodGeneration,
} from './generate-teaching-method.js';
import { TEACHING_METHOD_CONTEXT_LIMITS } from '../generation-limits.js';

export type CreateTeachingMethodResult =
  | {
      status: 'CREATED';
      generationId: string;
      proposal: GeneratedTeachingMethod;
      remainingErrors: RemainingError[];
    }
  /** Same answer for "does not exist" and "not yours": nothing is learnt of the others (A01). */
  | { status: 'TRAINING_NOT_TAUGHT' | 'GROUP_NOT_FOUND' | 'DOCUMENT_NOT_FOUND' }
  /** The competency of the exercises is not in the framework of the training (n° 25). */
  | { status: 'COMPETENCY_NOT_FOUND' }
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
    const access = await checkGenerationAccess(
      { trainers: this.trainers, groups: this.groups },
      trainerId,
      request,
    );
    if (access.status !== 'ALLOWED') return access;
    const refusal = await this.checkCardRequest(request);
    if (refusal !== null) return refusal;

    const excerpts = await this.searchExcerpts(request);
    if (excerpts.materialExcerpts.length === 0 && excerpts.documentExcerpts.length === 0) {
      return { status: 'NO_EXCERPT' };
    }
    const methods = await this.searchMethods(request.notion, access.trainer, access.profile);
    if (methods.length === 0) return { status: 'NO_METHOD' };

    const generation = await this.generate.execute({
      notion: request.notion,
      durationMin: request.durationMin,
      trainer: toTrainerPromptContext(access.trainer),
      group: access.profile === null ? null : toGroupPromptContext(access.profile),
      prerequisiteGaps: await this.prerequisiteGaps(access.profile),
      methods,
      ...excerpts,
      // A competency comes only with `withExercises` (TeachingMethodRequestSchema).
      ...(request.competencyCode !== undefined && {
        exercises: { competencyCode: request.competencyCode },
      }),
    });
    const generationId = await this.save(trainerId, request, access.profile, generation);

    const { proposal, remainingErrors } = generation;
    return { status: 'CREATED', generationId, proposal, remainingErrors };
  }

  /**
   * What only a card asks for: its reference document and the competency of its exercises. Always
   * called, so the document check is never an option a caller could forget.
   */
  private async checkCardRequest(
    request: TeachingMethodRequest,
  ): Promise<{ status: 'DOCUMENT_NOT_FOUND' | 'COMPETENCY_NOT_FOUND' } | null> {
    if (
      request.referenceDocumentId !== undefined &&
      !(await this.materials.isCitableDocument(request.referenceDocumentId, request.trainingCode))
    ) {
      return { status: 'DOCUMENT_NOT_FOUND' };
    }
    if (
      request.competencyCode !== undefined &&
      !(await this.competencies.listForTraining(request.trainingCode)).some(
        ({ code }) => code === request.competencyCode,
      )
    ) {
      return { status: 'COMPETENCY_NOT_FOUND' };
    }
    return null;
  }

  private async searchExcerpts(request: TeachingMethodRequest) {
    const materialExcerpts = await this.materials.searchSections(
      request,
      TEACHING_METHOD_CONTEXT_LIMITS.sections,
    );
    const documentExcerpts = await this.searchDocument(request);
    return { materialExcerpts, documentExcerpts };
  }

  /** The cards closest to the notion, suited to the group, without those the trainer excluded. */
  private async searchMethods(
    notion: string,
    trainer: Trainer,
    profile: GroupProfile | null,
  ): Promise<TeachingMethod[]> {
    const excluded = new Set(trainer.excludedMethods.map(({ methodCode }) => methodCode));
    const found = await this.vectorStore.searchTeachingMethods(
      notion,
      methodFilter(profile),
      // The excluded cards are dropped afterwards: ask for that many more.
      TEACHING_METHOD_CONTEXT_LIMITS.methods + excluded.size,
    );
    return found
      .map(({ method }) => method)
      .filter((method) => !excluded.has(method.code))
      .slice(0, TEACHING_METHOD_CONTEXT_LIMITS.methods);
  }

  private save(
    trainerId: string,
    request: TeachingMethodRequest,
    profile: GroupProfile | null,
    { proposal, remainingErrors, corrections, providedSources }: TeachingMethodGeneration,
  ): Promise<string> {
    return saveGeneration(this.prisma, {
      trainerId,
      kind: 'TEACHING_METHOD',
      profile,
      settings: toStoredTeachingMethodSettings(request),
      content: proposal,
      remainingErrors,
      corrections,
      citedSources: teachingMethodCitedSources(proposal),
      providedSources,
    });
  }

  /** Without a group, no gap: the card stays standard (ADR-0003, ADR-0011). */
  private async prerequisiteGaps(profile: GroupProfile | null): Promise<PrerequisiteGap[]> {
    if (profile === null) return [];
    const pairs = await this.competencies.findPrerequisitePairs(
      profile.competencies.map((competency) => competency.code),
    );
    return detectPrerequisiteGaps(profile.competencies, pairs);
  }

  private async searchDocument(request: TeachingMethodRequest): Promise<DocumentExcerpt[]> {
    if (request.referenceDocumentId === undefined) return [];
    const results = await this.vectorStore.searchReferenceChunks(
      request.notion,
      { trainingCode: request.trainingCode, documentId: request.referenceDocumentId },
      TEACHING_METHOD_CONTEXT_LIMITS.documentChunks,
    );
    return results.map(({ documentId, page, content }) => ({ documentId, page, content }));
  }
}

/** With a group, only the cards suited to its participation and size (ADR-0004, `suitedFor`). */
function methodFilter(profile: GroupProfile | null): TeachingMethodFilter {
  return profile === null ? {} : { participation: profile.participation, groupSize: profile.size };
}
