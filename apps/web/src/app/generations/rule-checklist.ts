import { Component, computed, input } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import type { GenerationViolationRule, RemainingError } from '@tandem/schemas';
import { Icon } from '../shared/icon';

/** A rule as the trainer reads it, and the codes of the API that check it. */
export interface CheckedRule {
  label: string;
  rules: readonly GenerationViolationRule[];
}

/**
 * The deterministic rules of a generation, folded in one line (« Règles du plan 10 / 10 »): what
 * holds is not shown first, only counted. Unfolded, each rule says whether it is met.
 */
@Component({
  selector: 'app-rule-checklist',
  imports: [Icon, MatExpansionModule],
  template: `
    <mat-expansion-panel class="rules">
      <mat-expansion-panel-header>
        <mat-panel-title>{{ title() }} {{ metCount() }} / {{ checks().length }}</mat-panel-title>
      </mat-expansion-panel-header>
      <ul>
        @for (check of checks(); track check.label) {
          <li [class.broken]="!check.met">
            <app-icon [name]="check.met ? 'check' : 'error'" class="rule-icon" />
            {{ check.label }}
          </li>
        }
      </ul>
    </mat-expansion-panel>
  `,
  styles: `
    .rules {
      margin-top: 1.5rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.25rem 0;
    }
    .rule-icon {
      width: 20px;
      height: 20px;
      flex: none;
      color: var(--mat-sys-primary);
    }
    .broken .rule-icon {
      color: var(--mat-sys-error);
    }
  `,
})
export class RuleChecklist {
  readonly title = input.required<string>();
  readonly rules = input.required<readonly CheckedRule[]>();
  readonly remainingErrors = input.required<readonly RemainingError[]>();

  protected readonly checks = computed(() => {
    const broken = new Set(this.remainingErrors().map(({ rule }) => rule));
    return this.rules().map(({ label, rules }) => ({
      label,
      met: !rules.some((rule) => broken.has(rule)),
    }));
  });
  protected readonly metCount = computed(() => this.checks().filter(({ met }) => met).length);
}
