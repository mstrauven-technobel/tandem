import { describe, expect, it } from 'vitest';

// Placeholder proving that strict TypeScript and Vitest run in a workspace.
// Delete it when the first real schema arrives (increment 3).
describe('toolchain', () => {
  it('runs a strict TypeScript test through Vitest', () => {
    const levels: readonly number[] = [0, 1, 2, 3];

    // noUncheckedIndexedAccess: an index access may be undefined.
    const highest: number | undefined = levels[3];

    expect(highest).toBe(3);
  });
});
