import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import {
  applyEach,
  form,
  FormField,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type { CreatedLessonPlan, LessonPlanProposal } from '@tandem/schemas';
import { apiErrorMessage } from '../../shared/api-error-message';
import { Icon } from '../../shared/icon';
import {
  applyEdits,
  type LessonPlanEditModel,
  toLessonPlanEditModel,
} from '../lesson-plan-edit-model';
import { LessonPlanApi } from '../lesson-plan-api';
import { LESSON_BLOCK_KIND_LABELS } from '../lesson-plan-labels';

const notBlank = (value: string) => (value.trim() === '' ? { kind: 'blank' } : undefined);

/**
 * The trainer's edit of a plan before validating it (ADR-0006): texts and durations, the frame of
 * the plan staying as generated. The API checks the plan again and gives back its remaining
 * errors: this form only refuses what can never be right (an empty text, a duration that is not a
 * whole number of minutes).
 */
@Component({
  selector: 'app-lesson-plan-editor',
  imports: [FormField, Icon, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule],
  templateUrl: './lesson-plan-editor.html',
  styleUrl: './lesson-plan-editor.scss',
})
export class LessonPlanEditor {
  readonly generationId = input.required<string>();
  readonly plan = input.required<LessonPlanProposal>();
  /** The plan as saved, with the errors the API found again. */
  readonly saved = output<CreatedLessonPlan>();
  readonly cancelled = output();

  private readonly api = inject(LessonPlanApi);

  protected readonly kindLabels = LESSON_BLOCK_KIND_LABELS;
  protected readonly model = linkedSignal<LessonPlanEditModel>(() =>
    toLessonPlanEditModel(this.plan()),
  );
  protected readonly editForm = form(this.model, (path) => {
    required(path.context);
    validate(path.context, ({ value }) => notBlank(value()));
    applyEach(path.hooks, (hook) => {
      required(hook.text);
      validate(hook.text, ({ value }) => notBlank(value()));
    });
    applyEach(path.days, (day) => {
      applyEach(day.blocks, (block) => {
        required(block.title);
        validate(block.title, ({ value }) => notBlank(value()));
        min(block.durationMin, 1);
        validate(block.durationMin, ({ value }) =>
          Number.isInteger(value()) ? undefined : { kind: 'notInteger' },
        );
      });
    });
  });

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  private readonly edited = computed(() => applyEdits(this.plan(), this.model()));
  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      this.editForm().valid() &&
      JSON.stringify(this.edited()) !== JSON.stringify(this.plan()),
  );

  protected save(): void {
    void submit(this.editForm, async () => {
      this.saving.set(true);
      this.errorMessage.set('');
      try {
        this.saved.emit(await this.api.updateContent(this.generationId(), this.edited()));
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.saving.set(false);
      }
    });
  }
}
