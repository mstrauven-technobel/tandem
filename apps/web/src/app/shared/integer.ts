import { type SchemaPath, validate } from '@angular/forms/signals';

/**
 * Like `required` or `min`, a rule of a signal form: minutes, days and counts are whole numbers, as
 * the API checks them. A number field accepts "2.5"; Angular has no such rule of its own.
 */
export function integer(path: SchemaPath<number>): void {
  validate(path, ({ value }) => (Number.isInteger(value()) ? undefined : { kind: 'notInteger' }));
}
