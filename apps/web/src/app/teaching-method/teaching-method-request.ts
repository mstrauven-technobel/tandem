import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  form,
  FormField,
  max,
  maxLength,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import type {
  CreatedTeachingMethod,
  LearnerGroup,
  TeachingMethodRequest as Request,
  TrainingCode,
} from '@tandem/schemas';
import { MAX_TEACHING_METHOD_DURATION_MIN, NOTION_MAX_LENGTH } from '@tandem/schemas/limits';
import { apiErrorMessage } from './api-error-message';
import { TeachingMethodApi } from './teaching-method-api';
import { TeachingMethodPreview } from './teaching-method-preview';

/** No null in a signal form model: '' means "not chosen" (no group: a standard card). */
interface RequestModel {
  trainingCode: TrainingCode | '';
  notion: string;
  durationMin: number;
  groupId: string;
}

/**
 * The teaching method request (CA1): training, notion, duration, and a group if the trainer wants
 * the card adapted to it. The limits come from @tandem/schemas, as for the API: never a copy.
 * Comfort only: the API validates the request again with its Zod schema (A03).
 */
@Component({
  selector: 'app-teaching-method-request',
  imports: [
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    TeachingMethodPreview,
  ],
  templateUrl: './teaching-method-request.html',
  styleUrl: './teaching-method-request.scss',
})
export class TeachingMethodRequest {
  private readonly api = inject(TeachingMethodApi);

  protected readonly notionMaxLength = NOTION_MAX_LENGTH;
  protected readonly maxDurationMin = MAX_TEACHING_METHOD_DURATION_MIN;

  protected readonly model = signal<RequestModel>({
    trainingCode: '',
    notion: '',
    durationMin: 30,
    groupId: '',
  });
  protected readonly requestForm = form(this.model, (path) => {
    required(path.trainingCode);
    required(path.notion);
    validate(path.notion, ({ value }) => (value().trim() === '' ? { kind: 'blank' } : undefined));
    maxLength(path.notion, NOTION_MAX_LENGTH);
    min(path.durationMin, 1);
    max(path.durationMin, MAX_TEACHING_METHOD_DURATION_MIN);
    validate(path.durationMin, ({ value }) =>
      Number.isInteger(value()) ? undefined : { kind: 'notInteger' },
    );
  });

  protected readonly trainings = signal<readonly TrainingCode[]>([]);
  private readonly groups = signal<readonly LearnerGroup[]>([]);
  /** Only the groups of the chosen training: the API refuses the others (GROUP_NOT_FOUND). */
  protected readonly trainingGroups = computed(() =>
    this.groups().filter(({ profile }) => profile.trainingCode === this.model().trainingCode),
  );

  protected readonly generating = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly created = signal<CreatedTeachingMethod | undefined>(undefined);

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.api
      .myProfile()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: ({ trainings }) => {
          this.trainings.set(trainings);
          const [only] = trainings;
          if (trainings.length === 1 && only) {
            this.model.update((model) => ({ ...model, trainingCode: only }));
          }
        },
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
      });
    this.api
      .myGroups()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (groups) => this.groups.set(groups),
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
      });
  }

  protected groupLabel({ profile, endDate }: LearnerGroup): string {
    return `Groupe de ${profile.size} apprenants, fin le ${endDate}`;
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.requestForm, async () => {
      const { trainingCode, notion, durationMin, groupId } = this.model();
      if (trainingCode === '') return; // Already refused by `required`: narrows the type.
      const request: Request = {
        trainingCode,
        notion: notion.trim(),
        durationMin,
        ...(groupId === '' ? {} : { groupId }),
      };
      this.generating.set(true);
      this.errorMessage.set('');
      this.created.set(undefined);
      try {
        this.created.set(await this.api.create(request));
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.generating.set(false);
      }
    });
  }
}
