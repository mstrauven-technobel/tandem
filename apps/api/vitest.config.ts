import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // SESSION_SECRET is required (ADR-0009): the tests use their own, never the one of `.env`.
    env: { SESSION_SECRET: 'test-only-session-secret-0123456789abcdef' },
  },
});
