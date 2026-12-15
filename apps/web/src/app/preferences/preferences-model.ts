import {
  type MethodComfortLevel,
  type MethodExclusionReason,
  type TeachingMethodSummary,
  type Trainer,
  type TrainerPreferencesUpdate,
  TrainerPreferencesUpdateSchema,
} from '@tandem/schemas';

/** A method's line on the preferences screen: one choice, or nothing yet. */
export type MethodChoice = MethodComfortLevel | 'EXCLUDED';

/** One line per method of the catalogue. No null in a signal form model: '' means "not set". */
export interface MethodLine {
  methodCode: string;
  name: string;
  choice: MethodChoice | '';
  reason: MethodExclusionReason | '';
}

export interface PreferencesModel {
  dayLengthMin: number;
  maxTheoryBlockMin: number;
  breakEveryMin: number;
  methods: MethodLine[];
}

/** The form from the trainer's profile: their two lists spread over the lines of the catalogue. */
export function fromTrainer(
  { planPreferences, methodComfort, excludedMethods }: Trainer,
  catalogue: readonly TeachingMethodSummary[],
): PreferencesModel {
  return {
    ...planPreferences,
    methods: catalogue.map(({ code, name }) => {
      const comfort = methodComfort.find(({ methodCode }) => methodCode === code);
      const exclusion = excludedMethods.find(({ methodCode }) => methodCode === code);
      return {
        methodCode: code,
        name,
        choice: exclusion ? 'EXCLUDED' : (comfort?.level ?? ''),
        reason: exclusion?.reason ?? '',
      };
    }),
  };
}

/**
 * What the form sends, checked by the same schema as the API's. A reason is kept only for an
 * excluded method: switched back to "À l'aise", the method keeps no reason.
 */
export function toPreferencesUpdate(model: PreferencesModel) {
  const { dayLengthMin, maxTheoryBlockMin, breakEveryMin, methods } = model;
  return TrainerPreferencesUpdateSchema.safeParse({
    planPreferences: { dayLengthMin, maxTheoryBlockMin, breakEveryMin },
    methodComfort: methods.flatMap(({ methodCode, choice }) =>
      choice === 'COMFORTABLE' || choice === 'TO_DISCOVER' ? [{ methodCode, level: choice }] : [],
    ),
    excludedMethods: methods.flatMap(({ methodCode, choice, reason }) =>
      choice === 'EXCLUDED' ? [reason === '' ? { methodCode } : { methodCode, reason }] : [],
    ),
  } satisfies Record<keyof TrainerPreferencesUpdate, unknown>);
}
