import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Required values (ADR-0009, ADR-0001): the tests use their own, never those of `.env`. The
    // key is not a real one: no test calls the API (testing.md).
    env: {
      SESSION_SECRET: 'test-only-session-secret-0123456789abcdef',
      ANTHROPIC_API_KEY: 'test-only-key',
      LLM_MODEL: 'claude-haiku-5-5',
      // Never sent: the tests replace the MCP client by the fake search.
      MCP_SERVER_TOKEN: 'test-only-mcp-server-token-0123456789',
    },
  },
});
