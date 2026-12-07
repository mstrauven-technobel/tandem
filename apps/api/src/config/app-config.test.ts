import { describe, expect, it } from 'vitest';
import { AppConfigSchema } from './app-config.js';

describe('AppConfigSchema', () => {
  it('gives the defaults when nothing is set', () => {
    expect(AppConfigSchema.parse({})).toEqual({
      PORT: 3000,
      WEB_ORIGIN: 'http://localhost:4200',
      PDF_READER_MAX_HEAP_MB: 64,
    });
  });

  it('reads the numbers given as text, as the environment gives them', () => {
    expect(AppConfigSchema.parse({ PORT: '8080', PDF_READER_MAX_HEAP_MB: '128' })).toMatchObject({
      PORT: 8080,
      PDF_READER_MAX_HEAP_MB: 128,
    });
  });

  it('refuses a PDF reader heap under 32 MB, which could stop the whole API', () => {
    expect(AppConfigSchema.safeParse({ PDF_READER_MAX_HEAP_MB: '31' }).success).toBe(false);
    expect(AppConfigSchema.safeParse({ PDF_READER_MAX_HEAP_MB: '32' }).success).toBe(true);
  });

  it('refuses an origin that is not an http or https URL', () => {
    expect(AppConfigSchema.safeParse({ WEB_ORIGIN: '*' }).success).toBe(false);
    expect(AppConfigSchema.safeParse({ WEB_ORIGIN: 'file:///etc' }).success).toBe(false);
  });

  it('refuses a port that is not a number', () => {
    expect(AppConfigSchema.safeParse({ PORT: 'http' }).success).toBe(false);
  });
});
