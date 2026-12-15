import { formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, LOCALE_ID, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import type { ApprovedGeneration, CreatedLessonPlan, GenerationKind } from '@tandem/schemas';
import { LearnerGroupApi } from '../../learner-groups/learner-group-api';
import { LessonPlanEditor } from '../../lesson-plan/lesson-plan-editor/lesson-plan-editor';
import { LessonPlanPreview } from '../../lesson-plan/lesson-plan-preview/lesson-plan-preview';
import { apiErrorMessage } from '../../shared/api-error-message';
import { formatMinutes } from '../../shared/durations';
import { Icon } from '../../shared/icon';
import {
  type SolutionStatusEvent,
  TeachingMethodPreview,
} from '../../teaching-method/teaching-method-preview';
import { GenerationApi } from '../generation-api';
import { GenerationReview } from '../generation-review/generation-review';

const KIND_LABELS: Partial<Record<GenerationKind, string>> = {
  TEACHING_METHOD: 'Fiche méthode',
  LESSON_PLAN: 'Plan de cours',
};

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
  protected readonly kindLabel = computed(() => {
    const detail = this.detail();
    return detail ? (KIND_LABELS[detail.kind] ?? '') : '';
  });

  /** Only its id is kept with the generation: the group is read to name it. */
  protected readonly group = rxResource({
    params: () => this.detail()?.groupId ?? undefined,
    stream: ({ params }) => this.groupApi.get(params),
  });
  protected readonly groupLabel = computed(() => {
    if (this.detail()?.groupId === null) return 'Sans groupe (version standard)';
    if (!this.group.hasValue()) return 'Groupe';
    const { profile, endDate } = this.group.value();
    return `Groupe de ${profile.size} apprenants, fin le ${this.formatDate(endDate)}`;
  });

  /** What was asked, in one line: kind, training, group, a plan's volume, creation date. */
  protected readonly facts = computed(() => {
    const detail = this.detail();
    if (!detail) return '';
    const volume =
      detail.kind === 'LESSON_PLAN'
        ? [
            `${detail.lessonPlan.settings.dayCount} jour(s)`,
            `${formatMinutes(detail.lessonPlan.settings.theoryDurationMin)} de théorie`,
          ]
        : [];
    return [
      this.kindLabel(),
      detail.trainingCode,
      this.groupLabel(),
      ...volume,
      `créée le ${this.formatDate(detail.createdAt)}`,
    ].join(' · ');
  });

  /** CA9, one line per change, with the version cited and the current one. */
  protected readonly changeLines = computed(() => {
    const changes = this.detail()?.changes;
    if (!changes) return [];
    const lines = changes.materials.map(
      ({ title, citedVersion, currentVersion }) =>
        `Support « ${title} » : construit sur la v${citedVersion}, support en v${currentVersion}.`,
    );
    if (changes.profile) {
      const { citedVersion, currentVersion } = changes.profile;
      lines.push(
        `Profil du groupe : construit sur la v${citedVersion}, profil en v${currentVersion}.`,
      );
    }
    return lines;
  });
  protected readonly changesTitle = computed(
    () =>
      `Ce qui a changé depuis ${this.detail()?.kind === 'LESSON_PLAN' ? 'ce plan' : 'cette fiche'}`,
  );

  protected readonly loadError = computed(() => {
    const error = this.generation.error();
    if (!error) return '';
    // Another trainer's generation answers 404 too: the API reveals nothing more (A01).
    return error instanceof HttpErrorResponse && error.status === 404
      ? 'Cette génération est introuvable.'
      : apiErrorMessage(error);
  });

  private formatDate(date: string): string {
    return formatDate(date, 'dd/MM/yyyy', this.locale);
  }

  protected approved({ status, validatedAt }: ApprovedGeneration): void {
    this.detail.update((detail) => detail && { ...detail, status, validatedAt });
  }

  /** Saved first, then shown: the box shows what the API holds. */
  protected async setSolutionStatus({
    exerciseNumber,
    solutionStatus,
  }: SolutionStatusEvent): Promise<void> {
    const detail = this.detail();
    if (detail?.kind !== 'TEACHING_METHOD') return;
    this.savingSolution.set(true);
    this.solutionError.set('');
    try {
      await this.api.setSolutionStatus(detail.generationId, exerciseNumber, solutionStatus);
      this.detail.update((current) => {
        if (current?.kind !== 'TEACHING_METHOD') return current;
        const { proposal } = current.teachingMethod;
        const exercises = proposal.exercises?.map((exercise, index) =>
          index === exerciseNumber - 1 ? { ...exercise, solutionStatus } : exercise,
        );
        return {
          ...current,
          teachingMethod: { ...current.teachingMethod, proposal: { ...proposal, exercises } },
        };
      });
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
