import { ExerciseLevelSchema } from '@tandem/schemas';

const levels = [...ExerciseLevelSchema.values];

/** The levels an exercise can target, read from the schema: never written by hand. */
export const FIRST_EXERCISE_LEVEL = Math.min(...levels);
export const LAST_EXERCISE_LEVEL = Math.max(...levels);
