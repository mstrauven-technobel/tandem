import { Component, computed, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { type MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
import { MatTabsModule } from '@angular/material/tabs';
import type {
  Exercise,
  RemainingError,
  GeneratedTeachingMethod,
  SolutionStatus,
} from '@tandem/schemas';
import { RuleChecklist } from '../generations/rule-checklist';
import { sourceLabel } from '../generations/source-label';
import { Diagram } from '../shared/diagram';
import { Icon } from '../shared/icon';
import { codeSpans } from './code-spans';
import { teachingMethodRules } from './teaching-method-checked-rules';
import { remainingErrorMessage } from '../generations/remaining-error-message';

/**
 * The card as the LLM wrote it, waiting for the trainer's validation, one tab per part. Every text
 * of the LLM goes through interpolation, which escapes it: never innerHTML (OWASP LLM05).
 */
@Component({
  selector: 'app-teaching-method-preview',
  imports: [Diagram, Icon, MatCardModule, MatCheckboxModule, MatTabsModule, RuleChecklist],
  templateUrl: './teaching-method-preview.html',
  styleUrl: './teaching-method-preview.scss',
})
export class TeachingMethodPreview {
  readonly teachingMethod = input.required<GeneratedTeachingMethod>();
  readonly remainingErrors = input.required<readonly RemainingError[]>();
  /** While the card waits for validation, and no check is being saved: each box can be ticked. */
  readonly solutionsCheckable = input(false);
  /** The trainer ticks or unticks a solution. The page saves it: this component keeps no state. */
  readonly solutionStatusChanged = output<SolutionStatusEvent>();

  protected readonly errorMessages = computed(() =>
    this.remainingErrors().map(remainingErrorMessage),
  );
  protected readonly totalMin = computed(() =>
    this.teachingMethod().steps.reduce((total, step) => total + step.durationMin, 0),
  );
  protected readonly rules = computed(() => teachingMethodRules(this.teachingMethod()));
  protected readonly exerciseTitle = exerciseTitle;
  protected readonly codeSpans = codeSpans;

  /**
   * The box goes back as it was: it follows the card, which changes once the page has saved the
   * check. Refused, the box still shows what the API holds.
   */
  protected updateSolutionStatus(
    exerciseNumber: number,
    { checked, source }: MatCheckboxChange,
  ): void {
    source.checked = !checked;
    this.solutionStatusChanged.emit({
      exerciseNumber,
      solutionStatus: checked ? 'VERIFIED' : 'TO_VERIFY',
    });
  }
  /** Every source of the card once: the justification's, then the matter's. */
  protected readonly sources = computed(() => {
    const { justification, content } = this.teachingMethod();
    return [
      ...new Set(
        [...justification.sources, ...content.flatMap((section) => section.sources)].map(
          sourceLabel,
        ),
      ),
    ];
  });
}

/** One solution ticked or unticked; `exerciseNumber` counts from 1, as the API. */
export interface SolutionStatusEvent {
  exerciseNumber: number;
  solutionStatus: SolutionStatus;
}

/** The competency is only on cards stored before exercises moved to the notion (2026-12-15). */
function exerciseTitle(exercise: Exercise): string {
  const title = 'bonus' in exercise ? 'Bonus' : `Niveau ${exercise.targetLevel}`;
  return exercise.competencyCode === undefined ? title : `${title} · ${exercise.competencyCode}`;
}
