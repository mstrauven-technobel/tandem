import { max, min, required, type SchemaPathTree, validate } from '@angular/forms/signals';
import { MAX_DAY_LENGTH_MIN } from '@tandem/schemas';

interface PlanDurationPaths {
  dayLengthMin: SchemaPathTree<number>;
  maxTheoryBlockMin: SchemaPathTree<number>;
  breakEveryMin: SchemaPathTree<number>;
}

/**
 * The limits of the shared Zod schema (`planDurationsShape`, `checkPlanDurations`) for a signal
 * form: whole minutes, a day of at most `MAX_DAY_LENGTH_MIN`, and a theory block or a stretch without a break
 * that fits in the day. Used by the preferences and by a plan request. The API checks them again.
 */
export function planDurationRules(path: PlanDurationPaths): void {
  for (const duration of [path.dayLengthMin, path.maxTheoryBlockMin, path.breakEveryMin]) {
    required(duration);
    min(duration, 1);
    validate(duration, ({ value }) =>
      Number.isInteger(value()) ? undefined : { kind: 'notInteger' },
    );
  }
  max(path.dayLengthMin, MAX_DAY_LENGTH_MIN);
  for (const withinDay of [path.maxTheoryBlockMin, path.breakEveryMin]) {
    validate(withinDay, ({ value, valueOf }) =>
      value() > valueOf(path.dayLengthMin) ? { kind: 'longerThanDay' } : undefined,
    );
  }
}
