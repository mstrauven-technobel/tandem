// A lesson plan, from the trainer's request to the stored generation (CA2, CA3, ADR-0012): check what
// the trainer may use (A01), complete the settings, gather the context (profile, sections), generate
// with corrections, then save the generation, its settings and the sources it really cites, waiting
// for the trainer's validation. Prisma is used directly for the generations (ADR-0007).
import type { PrismaClient } from '@tandem/db';
import {
  MAX_SEARCH_RESULTS,
  toGroupPromptContext,
  type GroupProfile,
  type LessonPlanProposal,
  type LessonPlanRequest,
  type LessonPlanSettings,
  type RemainingError,
} from '@tandem/schemas';
import type { CourseMaterialsService } from '../../../course-materials/course-materials.service.js';
import type { LearnerGroupsService } from '../../../learner-groups/learner-groups.service.js';
import type { TrainersService } from '../../../trainers/trainers.service.js';
import { lessonPlanCitedSources } from '../../domain/lesson-plan-rules.js';
import { saveGeneration } from '../generation/save-generation.js';
import { toStoredLessonPlanSettings } from '../generation/generation-json-columns.js';
import { checkGenerationAccess } from '../generation/check-generation-access.js';
import type { GenerateLessonPlan, LessonPlanGeneration } from './generate-lesson-plan.js';
import { completeLessonPlanSettings } from './lesson-plan-settings.js';

/**
 * Sections given to the LLM: more than a card gets, for a plan of several days (ADR-0012). The
 * most one search returns: the limit of the search is set by this need.
 */
const LESSON_PLAN_SECTION_LIMIT = MAX_SEARCH_RESULTS;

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
    private readonly generate: GenerateLessonPlan,
  ) {}

  /**
   * @param trainerId From the session only, never from the request (A01).
   * @throws LlmProviderError if the LLM cannot give a proposal: nothing is saved.
   */
  async execute(trainerId: string, request: LessonPlanRequest): Promise<CreateLessonPlanResult> {
    const access = await checkGenerationAccess(
      { trainers: this.trainers, groups: this.groups },
      trainerId,
      request,
    );
    if (access.status !== 'ALLOWED') return access;

    const settings = completeLessonPlanSettings(request, access.trainer.planPreferences);
    if (settings === null) return { status: 'INVALID_SETTINGS' };

    const materialExcerpts = await this.materials.searchSections(
      request,
      LESSON_PLAN_SECTION_LIMIT,
    );
    if (materialExcerpts.length === 0) return { status: 'NO_EXCERPT' };

    const generation = await this.generate.execute({
      notion: request.notion,
      settings,
      group: access.profile === null ? null : toGroupPromptContext(access.profile),
      materialExcerpts,
    });
    const generationId = await this.save(trainerId, request, settings, access.profile, generation);

    const { proposal, remainingErrors } = generation;
    return { status: 'CREATED', generationId, proposal, settings, remainingErrors };
  }

  private save(
    trainerId: string,
    request: LessonPlanRequest,
    settings: LessonPlanSettings,
    profile: GroupProfile | null,
    { proposal, remainingErrors, corrections, providedSources }: LessonPlanGeneration,
  ): Promise<string> {
    return saveGeneration(this.prisma, {
      trainerId,
      kind: 'LESSON_PLAN',
      profile,
      settings: toStoredLessonPlanSettings(request, settings),
      content: proposal,
      remainingErrors,
      corrections,
      citedSources: lessonPlanCitedSources(proposal),
      providedSources,
    });
  }
}
