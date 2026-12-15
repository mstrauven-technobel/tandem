import { Component, computed, input } from '@angular/core';
import { formatMinutes } from '../../shared/durations';
import { FIRST_EXERCISE_LEVEL, LAST_EXERCISE_LEVEL } from '../../teaching-method/exercise-levels';
import { activitiesLabel, kindLabel, type NewRequestModel } from '../new-request-model';

/** The request as it will be sent, for the trainer to check before generating. Reads only. */
@Component({
  selector: 'app-new-request-summary',
  templateUrl: './new-request-summary.html',
  styleUrl: './new-request-summary.scss',
})
export class NewRequestSummary {
  readonly request = input.required<NewRequestModel>();
  /** The chosen group, or « Sans groupe »: the page knows the groups. */
  readonly groupLabel = input.required<string>();
  /** The chosen imported PDF, if any. */
  readonly documentTitle = input<string>();
  /** Whether the durations of the preferences are changed for this request only. */
  readonly ownDurations = input.required<boolean>();

  protected readonly formatMinutes = formatMinutes;
  protected readonly firstExerciseLevel = FIRST_EXERCISE_LEVEL;
  protected readonly lastExerciseLevel = LAST_EXERCISE_LEVEL;
  protected readonly kindLabel = computed(() => kindLabel(this.request().kind));
  protected readonly activities = computed(() => activitiesLabel(this.request().imposedActivities));
}
