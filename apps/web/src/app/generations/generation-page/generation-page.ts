import { Component, computed, inject, input, linkedSignal, LOCALE_ID, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import type { ApprovedGeneration, CreatedLessonPlan } from '@tandem/schemas';
import { groupLabel, NO_GROUP_LABEL } from '../../learner-groups/group-profile-summary';
import { LearnerGroupApi } from '../../learner-groups/learner-group-api';
import { LessonPlanEditor } from '../../lesson-plan/lesson-plan-editor/lesson-plan-editor';
import { LessonPlanPreview } from '../../lesson-plan/lesson-plan-preview/lesson-plan-preview';
import { apiErrorMessage } from '../../shared/api-error-message';
import { Icon } from '../../shared/icon';
import {
  type SolutionStatusEvent,
  TeachingMethodPreview,
} from '../../teaching-method/teaching-method-preview';
import { GenerationApi } from '../generation-api';
import {
  changeLines,
  changesTitle,
  generationFacts,
  withSolutionStatus,
} from '../generation-facts';
import { GenerationReview } from '../generation-review/generation-review';

/**
 * One generation, read again from the API (n° 26): what was asked, the preview, and what the
 * trainer does with it (validate, edit a plan). Its own page, so a reload loses nothing.
 */
@Component({
  selector: 'app-generation-page',
  imports: [
    GenerationReview,
    Icon,
    LessonPlanEditor,
    LessonPlanPreview,
    MatButtonModule,
    MatProgressBarModule,
    TeachingMethodPreview,
  ],
  templateUrl: './generation-page.html',
  styleUrl: './generation-page.scss',
})
export class GenerationPage {
  private readonly api = inject(GenerationApi);
  private readonly groupApi = inject(LearnerGroupApi);
  private readonly locale = inject(LOCALE_ID);

  /** From the route `generations/:generationId`. */
  readonly generationId = input.required<string>();

  protected readonly generation = rxResource({
    params: () => this.generationId(),
    stream: ({ params }) => this.api.get(params),
  });
  /** As loaded, then as the trainer changes it here: approved, or a plan edited. */
  protected readonly detail = linkedSignal(() =>
    this.generation.hasValue() ? this.generation.value() : undefined,
  );
  protected readonly editing = linkedSignal({ source: this.detail, computation: () => false });
  /** One check saved at a time: two at once could each overwrite the other's card. */
  protected readonly savingSolution = signal(false);
  protected readonly solutionError = linkedSignal({
    source: this.generationId,
    computation: () => '',
  });
  /** The solutions of a card not checked yet: « Valider » waits for them. */
  protected readonly toVerifyCount = computed(() => {
    const detail = this.detail();
    if (detail?.kind !== 'TEACHING_METHOD') return 0;
    return (detail.teachingMethod.proposal.exercises ?? []).filter(
      ({ solutionStatus }) => solutionStatus === 'TO_VERIFY',
    ).length;
  });
  /** Only its id is kept with the generation: the group is read to name it. */
  protected readonly group = rxResource({
    params: () => this.detail()?.groupId ?? undefined,
    stream: ({ params }) => this.groupApi.get(params),
  });
  protected readonly groupLabel = computed(() => {
    if (this.detail()?.groupId === null) return NO_GROUP_LABEL;
    return this.group.hasValue() ? groupLabel(this.group.value(), this.locale) : 'Groupe';
  });

  protected readonly facts = computed(() => {
    const detail = this.detail();
    return detail ? generationFacts(detail, this.groupLabel(), this.locale) : '';
  });
  protected readonly changeLines = computed(() => {
    const detail = this.detail();
    return detail ? changeLines(detail.changes) : [];
  });
  protected readonly changesTitle = computed(() => {
    const detail = this.detail();
    return detail ? changesTitle(detail.kind) : '';
  });

  protected readonly loadError = computed(() => {
    const error = this.generation.error();
    return error ? apiErrorMessage(error, 'Cette génération est introuvable.') : '';
  });

  protected approved({ status, validatedAt }: ApprovedGeneration): void {
    this.detail.update((detail) => detail && { ...detail, status, validatedAt });
  }

  /** Saved first, then shown: the box shows what the API holds. */
  protected async solutionStatusChanged({
    exerciseNumber,
    solutionStatus,
  }: SolutionStatusEvent): Promise<void> {
    const detail = this.detail();
    if (detail?.kind !== 'TEACHING_METHOD') return;
    this.savingSolution.set(true);
    this.solutionError.set('');
    try {
      await this.api.updateSolutionStatus(detail.generationId, exerciseNumber, solutionStatus);
      this.detail.update(
        (current) => current && withSolutionStatus(current, exerciseNumber, solutionStatus),
      );
    } catch (error) {
      this.solutionError.set(apiErrorMessage(error));
    } finally {
      this.savingSolution.set(false);
    }
  }

  /** The edited plan replaces the shown one, with the errors the API found again. */
  protected planEdited(lessonPlan: CreatedLessonPlan): void {
    this.detail.update((detail) =>
      detail?.kind === 'LESSON_PLAN' ? { ...detail, lessonPlan } : detail,
    );
  }
}
