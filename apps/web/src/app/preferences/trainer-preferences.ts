import { Location } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form, FormField, max, min, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MAX_DAY_LENGTH_MIN, type Trainer } from '@tandem/schemas';
import { forkJoin } from 'rxjs';
import { apiErrorMessage } from '../shared/api-error-message';
import { formatMinutes } from '../shared/durations';
import { Icon } from '../shared/icon';
import { EXCLUSION_REASON_LABELS, METHOD_CHOICES } from './preferences-labels';
import { fromTrainer, type PreferencesModel, toPreferencesUpdate } from './preferences-model';
import { PreferencesApi } from './preferences-api';

const wholeMinutes = (value: number) =>
  Number.isInteger(value) ? undefined : { kind: 'notInteger' };

/**
 * The trainer's preferences (CA13): the default durations of their plans, and how they feel about
 * each method. Comfort levels and exclusions are for this trainer only.
 */
@Component({
  selector: 'app-trainer-preferences',
  imports: [
    FormField,
    Icon,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
  ],
  templateUrl: './trainer-preferences.html',
  styleUrl: './trainer-preferences.scss',
})
export class TrainerPreferences {
  private readonly api = inject(PreferencesApi);
  private readonly snackBar = inject(MatSnackBar);
  private readonly location = inject(Location);

  protected readonly maxDayLength = MAX_DAY_LENGTH_MIN;
  protected readonly choices = METHOD_CHOICES;
  protected readonly reasons = Object.entries(EXCLUSION_REASON_LABELS);
  protected readonly formatMinutes = formatMinutes;
  protected readonly apiErrorMessage = apiErrorMessage;

  /** The profile and the catalogue, together: a line needs both. */
  protected readonly loaded = rxResource({
    stream: () => forkJoin({ trainer: this.api.me(), catalogue: this.api.methods() }),
  });
  /** The profile last saved: the loaded one, then each one saved here. */
  private readonly saved = linkedSignal<Trainer | undefined>(() =>
    this.loaded.hasValue() ? this.loaded.value().trainer : undefined,
  );
  private readonly catalogue = computed(() =>
    this.loaded.hasValue() ? this.loaded.value().catalogue : [],
  );
  private readonly savedModel = computed(() => {
    const trainer = this.saved();
    return trainer && fromTrainer(trainer, this.catalogue());
  });

  /** The form starts again from each saved profile. */
  protected readonly model = linkedSignal<PreferencesModel>(
    () =>
      this.savedModel() ?? { dayLengthMin: 0, maxTheoryBlockMin: 0, breakEveryMin: 0, methods: [] },
  );
  // The same limits as the shared Zod schema: a theory block or a stretch without a break fits in
  // the day. The API checks them again.
  protected readonly preferencesForm = form(this.model, (path) => {
    for (const duration of [path.dayLengthMin, path.maxTheoryBlockMin, path.breakEveryMin]) {
      required(duration);
      min(duration, 1);
      validate(duration, ({ value }) => wholeMinutes(value()));
    }
    max(path.dayLengthMin, MAX_DAY_LENGTH_MIN);
    for (const withinDay of [path.maxTheoryBlockMin, path.breakEveryMin]) {
      validate(withinDay, ({ value, valueOf }) =>
        value() > valueOf(path.dayLengthMin) ? { kind: 'longerThanDay' } : undefined,
      );
    }
  });

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      this.preferencesForm().valid() &&
      JSON.stringify(this.model()) !== JSON.stringify(this.savedModel()),
  );

  protected back(): void {
    this.location.back();
  }

  protected save(): void {
    void submit(this.preferencesForm, async () => {
      const result = toPreferencesUpdate(this.model());
      // The button is off while a field is wrong: this only narrows the type.
      if (!result.success) return;
      this.saving.set(true);
      this.errorMessage.set('');
      try {
        this.saved.set(await this.api.update(result.data));
        this.snackBar.open('Préférences enregistrées.', 'OK', { duration: 5000 });
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.saving.set(false);
      }
    });
  }
}
