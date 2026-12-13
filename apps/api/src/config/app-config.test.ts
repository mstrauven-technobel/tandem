import { describe, expect, it } from 'vitest';
import { AppConfigSchema } from './app-config.js';

/** The values without a default. */
const SECRET = {
  SESSION_SECRET: 'x'.repeat(32),
  ANTHROPIC_API_KEY: 'test-only-key',
  LLM_MODEL: 'claude-haiku-5-5',
  MCP_SERVER_TOKEN: 'y'.repeat(32),
};

describe('AppConfigSchema', () => {
  it('gives the defaults when only the required values are set', () => {
    expect(AppConfigSchema.parse(SECRET)).toEqual({
      PORT: 3000,
      WEB_ORIGIN: 'http://localhost:4200',
      PDF_READER_MAX_HEAP_MB: 64,
      DATABASE_URL: expect.stringMatching(/^file:.*packages[\\/]db[\\/]dev\.db$/) as unknown,
      SESSION_SECRET: SECRET.SESSION_SECRET,
      ANTHROPIC_API_KEY: SECRET.ANTHROPIC_API_KEY,
      LLM_MODEL: 'claude-haiku-5-5',
      LLM_EFFORT: 'medium',
      MCP_SERVER_URL: new URL('http://127.0.0.1:3001/mcp'),
      MCP_SERVER_TOKEN: SECRET.MCP_SERVER_TOKEN,
    });
  });

  it('reads the numbers given as text, as the environment gives them', () => {
    expect(
      AppConfigSchema.parse({ ...SECRET, PORT: '8080', PDF_READER_MAX_HEAP_MB: '128' }),
    ).toMatchObject({ PORT: 8080, PDF_READER_MAX_HEAP_MB: 128 });
  });

  it('refuses a PDF reader heap under 32 MB, which could stop the whole API', () => {
    expect(AppConfigSchema.safeParse({ ...SECRET, PDF_READER_MAX_HEAP_MB: '31' }).success).toBe(
      false,
    );
    expect(AppConfigSchema.safeParse({ ...SECRET, PDF_READER_MAX_HEAP_MB: '32' }).success).toBe(
      true,
    );
  });

  it('refuses an origin that is not an http or https URL', () => {
    expect(AppConfigSchema.safeParse({ ...SECRET, WEB_ORIGIN: '*' }).success).toBe(false);
    expect(AppConfigSchema.safeParse({ ...SECRET, WEB_ORIGIN: 'file:///etc' }).success).toBe(false);
  });

  it('keeps the front as an origin, as browsers send it', () => {
    expect(
      AppConfigSchema.parse({ ...SECRET, WEB_ORIGIN: 'https://tandem.example/' }).WEB_ORIGIN,
    ).toBe('https://tandem.example');
  });

  it('refuses a port that is not a number', () => {
    expect(AppConfigSchema.safeParse({ ...SECRET, PORT: 'http' }).success).toBe(false);
  });

  it('refuses to start without a session secret, or with a short one', () => {
    expect(AppConfigSchema.safeParse({}).success).toBe(false);
    expect(AppConfigSchema.safeParse({ ...SECRET, SESSION_SECRET: 'x'.repeat(31) }).success).toBe(
      false,
    );
  });

  it('refuses to start without an Anthropic key or a model', () => {
    expect(AppConfigSchema.safeParse({ ...SECRET, ANTHROPIC_API_KEY: '' }).success).toBe(false);
    expect(AppConfigSchema.safeParse({ ...SECRET, LLM_MODEL: undefined }).success).toBe(false);
  });

  it('refuses a model ADR-0001 does not allow', () => {
    expect(AppConfigSchema.safeParse({ ...SECRET, LLM_MODEL: 'claude-fable-5-2' }).success).toBe(
      false,
    );
  });

  it('refuses a database that is not an SQLite file', () => {
    expect(
      AppConfigSchema.safeParse({ ...SECRET, DATABASE_URL: 'postgres://localhost/tandem' }).success,
    ).toBe(false);
  });

  it('refuses to start without the MCP server token, or with a short one', () => {
    expect(AppConfigSchema.safeParse({ ...SECRET, MCP_SERVER_TOKEN: undefined }).success).toBe(
      false,
    );
    expect(AppConfigSchema.safeParse({ ...SECRET, MCP_SERVER_TOKEN: 'y'.repeat(31) }).success).toBe(
      false,
    );
  });

  it.each(['http://mcp.example.com/mcp', 'http://localhost:3001/mcp', 'http://[::1]:3001/mcp'])(
    'refuses an MCP server elsewhere than on 127.0.0.1, where the token would travel (%s)',
    (url) => {
      expect(AppConfigSchema.safeParse({ ...SECRET, MCP_SERVER_URL: url }).success).toBe(false);
    },
  );

  it('takes another port of 127.0.0.1', () => {
    expect(
      AppConfigSchema.parse({ ...SECRET, MCP_SERVER_URL: 'http://127.0.0.1:3101/mcp' })
        .MCP_SERVER_URL.href,
    ).toBe('http://127.0.0.1:3101/mcp');
  });
});
