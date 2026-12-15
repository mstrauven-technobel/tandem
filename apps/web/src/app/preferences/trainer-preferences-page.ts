import { Location } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form, FormField, submit } from '@angular/forms/signals';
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
import { planDurationRules } from '../shared/plan-duration-rules';
import { Icon } from '../shared/icon';
import { EXCLUSION_REASON_LABELS, METHOD_CHOICES } from './preferences-labels';
import { fromTrainer, type PreferencesModel, toPreferencesUpdate } from './preferences-model';
import { TrainerApi } from '../session/trainer-api';
import { PreferencesApi } from './preferences-api';

/**
 * The trainer's preferences (CA13): the default durations of their plans, and how they feel about
 * each method. Comfort levels and exclusions are for this trainer only.
 */
@Component({
  selector: 'app-trainer-preferences-page',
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
  templateUrl: './trainer-preferences-page.html',
  styleUrl: './trainer-preferences-page.scss',
})
export class TrainerPreferencesPage {
  private readonly api = inject(PreferencesApi);
  private readonly trainerApi = inject(TrainerApi);
  private readonly snackBar = inject(MatSnackBar);
  private readonly location = inject(Location);

  protected readonly maxDayLength = MAX_DAY_LENGTH_MIN;
  protected readonly choices = METHOD_CHOICES;
  protected readonly reasons = Object.entries(EXCLUSION_REASON_LABELS);
  protected readonly formatMinutes = formatMinutes;
  protected readonly apiErrorMessage = apiErrorMessage;

  /** The profile and the catalogue, together: a line needs both. */
  protected readonly loaded = rxResource({
    stream: () =>
      forkJoin({
        trainer: this.trainerApi.getTrainer(),
        catalogue: this.api.listTeachingMethods(),
      }),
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
  protected readonly preferencesForm = form(this.model, planDurationRules);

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

  protected updatePreferences(): void {
    void submit(this.preferencesForm, async () => {
      const result = toPreferencesUpdate(this.model());
      // The button is off while a field is wrong: this only narrows the type.
      if (!result.success) return;
      this.saving.set(true);
      this.errorMessage.set('');
      try {
        this.saved.set(await this.api.updatePreferences(result.data));
        this.snackBar.open('Préférences enregistrées.', 'OK');
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.saving.set(false);
      }
    });
  }
}
