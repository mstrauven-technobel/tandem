// A lesson plan, from the trainer's request to the stored generation (CA2, CA3, ADR-0012): check what
// the trainer may use (A01), complete the settings, gather the context (profile, sections), generate
// with corrections, then save the generation, its settings and the sources it really cites, waiting
// for the trainer's validation. Prisma is used directly for the generations (ADR-0007).
import type { PrismaClient } from '@tandem/db';
import {
  toGroupPromptContext,
  type GroupProfile,
  type LessonPlanProposal,
  type LessonPlanRequest,
  type LessonPlanSettings,
  type RemainingError,
} from '@tandem/schemas';
import type { VectorStore } from '@tandem/vector-store';
import type { CourseMaterialsService } from '../../course-materials/course-materials.service.js';
import type { LearnerGroupsService } from '../../learner-groups/learner-groups.service.js';
import type { TrainersService } from '../../trainers/trainers.service.js';
import { searchCurrentSections, sourceRows } from './generation-context.js';
import type { GenerateLessonPlan } from './generate-lesson-plan.js';
import { completeLessonPlanSettings } from './lesson-plan-settings.js';

/** Sections given to the LLM: more than a card's 6, for a plan of several days (ADR-0012). */
const PLAN_SECTION_LIMIT = 12;

export type CreateLessonPlanResult =
  | {
      status: 'CREATED';
      generationId: string;
      proposal: LessonPlanProposal;
      /** The settings applied, shown to the trainer so they can change them (CA3). */
      settings: LessonPlanSettings;
      remainingErrors: RemainingError[];
    }
  /** Same answer for "does not exist" and "not yours": nothing is learnt of the others (A01). */
  | { status: 'TRAINING_NOT_TAUGHT' | 'GROUP_NOT_FOUND' }
  /** The completed settings do not hold together: the request is refused before any cost. */
  | { status: 'INVALID_SETTINGS' }
  /** Nothing to build a sourced plan on: the LLM is not called. */
  | { status: 'NO_EXCERPT' };

export class CreateLessonPlan {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly trainers: TrainersService,
    private readonly groups: LearnerGroupsService,
    private readonly materials: CourseMaterialsService,
    private readonly vectorStore: VectorStore,
    private readonly generate: GenerateLessonPlan,
  ) {}

  /**
   * @param trainerId From the session only, never from the request (A01).
   * @throws LlmProviderError if the LLM cannot give a proposal: nothing is saved.
   */
  async execute(trainerId: string, request: LessonPlanRequest): Promise<CreateLessonPlanResult> {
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

    const settings = completeLessonPlanSettings(request, trainer.planPreferences);
    if (settings === null) return { status: 'INVALID_SETTINGS' };

    const materialExcerpts = await searchCurrentSections(
      this.vectorStore,
      this.materials,
      request,
      PLAN_SECTION_LIMIT,
    );
    if (materialExcerpts.length === 0) return { status: 'NO_EXCERPT' };

    const { proposal, remainingErrors, corrections, providedSources } = await this.generate.execute(
      {
        notion: request.notion,
        settings,
        group: profile === null ? null : toGroupPromptContext(profile),
        materialExcerpts,
      },
    );

    const generation = await this.prisma.generation.create({
      data: {
        trainerId,
        kind: 'LESSON_PLAN',
        groupId: profile?.groupId ?? null,
        groupProfileVersion: profile?.version ?? null,
        // Never the group id: it lives in its own column, which the purge of the group clears.
        settings: { trainingCode: request.trainingCode, notion: request.notion, ...settings },
        content: proposal,
        valid: remainingErrors.length === 0,
        attempts: corrections,
        remainingErrors,
        reviewNotes: [], // No LLM judge in V1 (ADR-0006, revision of 2026-12-09).
        ...sourceRows(citedSources(proposal), providedSources),
      },
      select: { id: true },
    });

    return {
      status: 'CREATED',
      generationId: generation.id,
      proposal,
      settings,
      remainingErrors,
    };
  }
}

/** Only the theory blocks cite (ADR-0012). */
export function citedSources(proposal: LessonPlanProposal) {
  return proposal.days.flatMap((day) =>
    day.blocks.flatMap((block) => (block.kind === 'THEORY' ? block.sources : [])),
  );
}
