import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type {
  LessonBlock,
  LessonPlanProposal,
  LessonPlanSettings,
  RemainingError,
} from '@tandem/schemas';
import { ACTIVITY_LABELS } from '@tandem/schemas/activities';
import { formatMinutes } from '../shared/durations';
import { Icon } from '../shared/icon';
import { remainingErrorMessage } from '../teaching-method/remaining-error-message';
import { sourceLabel } from '../teaching-method/teaching-method-preview';

export const KIND_LABELS: Record<LessonBlock['kind'], string> = {
  THEORY: 'Théorie',
  PRACTICE: 'Pratique',
  ACTIVITY: 'Activité',
  RECAP: 'Récap',
  BREAK: 'Pause',
};

/** What a block teaches, reviews or imposes, under its title. */
function blockDetail(block: LessonBlock): string {
  switch (block.kind) {
    case 'THEORY':
    case 'RECAP':
      return block.notions.join(', ');
    case 'ACTIVITY':
      return ACTIVITY_LABELS[block.activityCode];
    case 'PRACTICE':
    case 'BREAK':
      return '';
  }
}

/**
 * The lesson plan as the LLM wrote it, waiting for the trainer's validation, with the settings the
 * API applied (CA3): what the trainer asked, completed by their preferences and the defaults. Every
 * text of the LLM goes through interpolation, which escapes it: never innerHTML (OWASP LLM05).
 */
@Component({
  selector: 'app-lesson-plan-preview',
  imports: [Icon, MatCardModule],
  templateUrl: './lesson-plan-preview.html',
  styleUrl: './lesson-plan-preview.scss',
})
export class LessonPlanPreview {
  readonly plan = input.required<LessonPlanProposal>();
  readonly settings = input.required<LessonPlanSettings>();
  readonly remainingErrors = input.required<readonly RemainingError[]>();

  protected readonly formatMinutes = formatMinutes;

  protected readonly errorMessages = computed(() =>
    this.remainingErrors().map(remainingErrorMessage),
  );
  protected readonly activities = computed(
    () =>
      this.settings()
        .imposedActivities.map((code) => ACTIVITY_LABELS[code])
        .join(', ') || 'aucune',
  );
  protected readonly days = computed(() =>
    this.plan().days.map((day) => ({
      day: day.day,
      totalMin: day.blocks.reduce((total, block) => total + block.durationMin, 0),
      hooks: this.plan().storyline.hooks.filter((hook) => hook.day === day.day),
      blocks: day.blocks.map((block) => ({
        kind: KIND_LABELS[block.kind],
        title: block.title,
        durationMin: block.durationMin,
        detail: blockDetail(block),
        sources: block.kind === 'THEORY' ? block.sources.map(sourceLabel).join(' ; ') : '',
      })),
    })),
  );
}
