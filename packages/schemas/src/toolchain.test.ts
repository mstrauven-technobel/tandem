import { describe, expect, it } from 'vitest';

// Placeholder for the toolchain. Delete it when the first real schema arrives (increment 3).
// `npm test` proves that Vitest runs in a workspace. Vitest strips types without checking them:
// strict mode is checked by `npm run typecheck`, which fails if the @ts-expect-error below is unused.
describe('toolchain', () => {
  it('runs a TypeScript test through Vitest', () => {
    const levels: readonly number[] = [0, 1, 2, 3];

    // @ts-expect-error noUncheckedIndexedAccess: an index access may be undefined.
    const highest: number = levels[3];

    expect(highest).toBe(3);
  });
});
