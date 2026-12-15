import { Component, computed, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { type MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
import { MatTabsModule } from '@angular/material/tabs';
import type {
  Exercise,
  GenerationSource,
  RemainingError,
  GeneratedTeachingMethod,
  SolutionStatus,
} from '@tandem/schemas';
import { type CheckedRule, RuleChecklist } from '../generations/rule-checklist';
import { Diagram } from '../shared/diagram';
import { Icon } from '../shared/icon';
import { codeSpans } from './code-spans';
import { FIRST_EXERCISE_LEVEL, LAST_EXERCISE_LEVEL } from './exercise-levels';
import { remainingErrorMessage } from '../generations/remaining-error-message';

/** The rules of a teaching method card, as the trainer reads them. */
export const TEACHING_METHOD_RULES: readonly CheckedRule[] = [
  {
    label: 'Une méthode du catalogue proposé, hors de vos exclusions',
    rules: ['METHOD_NOT_PROVIDED', 'METHOD_EXCLUDED'],
  },
  { label: 'Des étapes qui remplissent la durée de la séance', rules: ['TOTAL_DURATION_MISMATCH'] },
  { label: 'La matière à enseigner, prête à l’emploi', rules: ['CONTENT_MISSING'] },
  {
    label: 'Une justification et une matière qui citent les supports',
    rules: ['JUSTIFICATION_SOURCE_MISSING', 'SECTION_SOURCE_MISSING', 'UNKNOWN_SOURCE'],
  },
  { label: 'Des durées en minutes entières', rules: ['INVALID_DURATION'] },
  { label: 'Des diagrammes d’un type accepté, sans ligne interdite', rules: ['DIAGRAM_INVALID'] },
];

/** Only for a card asked with exercises (`withExercises`, n° 25). */
export const EXERCISE_RULES: readonly CheckedRule[] = [
  {
    label: `Un exercice par niveau, de ${FIRST_EXERCISE_LEVEL} à ${LAST_EXERCISE_LEVEL}, et un bonus`,
    rules: ['EXERCISE_LEVEL_MISSING', 'EXERCISE_BONUS_MISSING'],
  },
  {
    label: 'Des exercices complets, en nombre raisonnable',
    rules: ['EXERCISE_INVALID', 'EXERCISE_TOO_MANY'],
  },
];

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
  readonly solutionStatusChange = output<SolutionStatusEvent>();

  protected readonly errorMessages = computed(() =>
    this.remainingErrors().map(remainingErrorMessage),
  );
  protected readonly totalMin = computed(() =>
    this.teachingMethod().steps.reduce((total, step) => total + step.durationMin, 0),
  );
  /** The exercise rules only for a card asked with exercises: the others were never checked. */
  protected readonly rules = computed(() =>
    this.teachingMethod().exercises === undefined
      ? TEACHING_METHOD_RULES
      : [...TEACHING_METHOD_RULES, ...EXERCISE_RULES],
  );
  protected readonly exerciseTitle = exerciseTitle;
  protected readonly codeSpans = codeSpans;

  /**
   * The box goes back as it was: it follows the card, which changes once the page has saved the
   * check. Refused, the box still shows what the API holds.
   */
  protected checkSolution(exerciseNumber: number, { checked, source }: MatCheckboxChange): void {
    source.checked = !checked;
    this.solutionStatusChange.emit({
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

export function sourceLabel(source: GenerationSource): string {
  return source.kind === 'MATERIAL'
    ? `Support ${source.materialId}, version ${source.version}, section ${source.sectionId}`
    : `Document ${source.documentId}, page ${source.page}`;
}
