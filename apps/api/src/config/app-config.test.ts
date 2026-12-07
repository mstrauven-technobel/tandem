import { describe, expect, it } from 'vitest';
import { AppConfigSchema } from './app-config.js';

/** The only value without a default. */
const SECRET = { SESSION_SECRET: 'x'.repeat(32) };

describe('AppConfigSchema', () => {
  it('gives the defaults when only the session secret is set', () => {
    expect(AppConfigSchema.parse(SECRET)).toEqual({
      PORT: 3000,
      WEB_ORIGIN: 'http://localhost:4200',
      PDF_READER_MAX_HEAP_MB: 64,
      DATABASE_URL: expect.stringMatching(/^file:.*packages[\\/]db[\\/]dev\.db$/) as unknown,
      SESSION_SECRET: SECRET.SESSION_SECRET,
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
    expect(AppConfigSchema.safeParse({ SESSION_SECRET: 'x'.repeat(31) }).success).toBe(false);
  });

  it('refuses a database that is not an SQLite file', () => {
    expect(
      AppConfigSchema.safeParse({ ...SECRET, DATABASE_URL: 'postgres://localhost/tandem' }).success,
    ).toBe(false);
  });
});
