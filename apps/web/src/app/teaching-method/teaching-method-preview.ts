import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type { GenerationSource, RemainingError, TeachingMethodProposal } from '@tandem/schemas';
import { type CheckedRule, RuleChecklist } from '../generations/rule-checklist';
import { Icon } from '../shared/icon';
import { remainingErrorMessage } from './remaining-error-message';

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
];

/** Only for a card asked with exercises (`withExercises`, n° 25): shown from n° 25b. */
export const EXERCISE_RULES: readonly CheckedRule[] = [
  {
    label: 'Un exercice par niveau du groupe et un bonus',
    rules: ['EXERCISE_LEVEL_MISSING', 'EXERCISE_BONUS_MISSING'],
  },
];

/**
 * The card as the LLM wrote it, waiting for the trainer's validation. Every text of the LLM goes
 * through interpolation, which escapes it: never innerHTML (OWASP LLM05).
 */
@Component({
  selector: 'app-teaching-method-preview',
  imports: [Icon, MatCardModule, RuleChecklist],
  templateUrl: './teaching-method-preview.html',
  styleUrl: './teaching-method-preview.scss',
})
export class TeachingMethodPreview {
  readonly card = input.required<TeachingMethodProposal>();
  readonly remainingErrors = input.required<readonly RemainingError[]>();

  protected readonly errorMessages = computed(() =>
    this.remainingErrors().map(remainingErrorMessage),
  );
  protected readonly totalMin = computed(() =>
    this.card().steps.reduce((total, step) => total + step.durationMin, 0),
  );
  protected readonly rules = TEACHING_METHOD_RULES;
  /** Every source of the card once: the justification's, then the matter's. */
  protected readonly sources = computed(() => {
    const { justification, content } = this.card();
    return [
      ...new Set(
        [...justification.sources, ...content.flatMap((section) => section.sources)].map(
          sourceLabel,
        ),
      ),
    ];
  });
}

export function sourceLabel(source: GenerationSource): string {
  return source.kind === 'MATERIAL'
    ? `Support ${source.materialId}, version ${source.version}, section ${source.sectionId}`
    : `Document ${source.documentId}, page ${source.page}`;
}
