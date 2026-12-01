import { z } from 'zod';

export const TrainingCodeSchema = z.enum(['DEV', 'NET']);
export type TrainingCode = z.infer<typeof TrainingCodeSchema>;

/** Code of the competency framework, prefixed by the training: `DEV-LOOPS`, `NET-VLAN`. */
export const CompetencyCodeSchema = z
  .string()
  .regex(/^[A-Z]+-[A-Z0-9]+(-[A-Z0-9]+)*$/, { error: 'Expected a competency code like DEV-LOOPS' });
export type CompetencyCode = z.infer<typeof CompetencyCodeSchema>;

/** Stable identifier written in lowercase with dashes: `dev-loops`, `pitfall-off-by-one`. */
export const SlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'Expected lowercase words separated by dashes' });

/** Free text that must say something: blank strings are rejected. */
export const TextSchema = z.string().trim().min(1);

export const DurationMinSchema = z.int().positive();

/** Shared scale: group participation, suited participation and heterogeneity of a method. */
export const LowMediumHighSchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export type LowMediumHigh = z.infer<typeof LowMediumHighSchema>;

/** A list of codes without duplicates: duplicates would break the database primary keys. */
export const uniqueArray = <T extends z.ZodType<string>>(item: T) =>
  z
    .array(item)
    .refine((items) => new Set(items).size === items.length, { error: 'Duplicate values' });
