// The configuration of the API, read from the environment (and `.env`, never versioned) and checked
// once at start: the API refuses to start on a missing or invalid value (ADR-0008).
import { join } from 'node:path';
import { MCP_SERVER_TOKEN_MIN_LENGTH } from '@tandem/schemas';
import { z } from 'zod';
import { DOCUMENT_LIMITS } from '../course-materials/domain/document-extraction.js';
import {
  LLM_EFFORTS,
  LLM_MODELS,
} from '../teaching-assistant/infrastructure/anthropic-llm-provider.js';

/**
 * Below about 3 MB of heap, V8 stops the whole process, not only the PDF reader (ADR-0005).
 * 32 MB leaves a wide margin; the default stays at 64 MB.
 */
export const MIN_PDF_READER_HEAP_MB = 32;

/** An HMAC key shorter than this is too easy to guess (ADR-0009). */
export const MIN_SESSION_SECRET_LENGTH = 32;

/**
 * The same database as the other scripts, which run from packages/db (`file:./dev.db` there). A
 * relative path would be read from apps/api: the default is absolute, as in tools/indexer.
 */
const DEFAULT_DATABASE_URL = `file:${join(import.meta.dirname, '..', '..', '..', '..', 'packages', 'db', 'dev.db')}`;

export const AppConfigSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  /**
   * The only origin allowed by CORS and by the origin guard: the Angular front. Kept as an origin
   * (`http://localhost:4200`, no path, no trailing slash), as browsers send it in `Origin`.
   */
  WEB_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .default('http://localhost:4200')
    .transform((url) => new URL(url).origin),
  PDF_READER_MAX_HEAP_MB: z.coerce
    .number()
    .int()
    .min(MIN_PDF_READER_HEAP_MB)
    .default(DOCUMENT_LIMITS.maxHeapMb),
  DATABASE_URL: z.string().startsWith('file:').default(DEFAULT_DATABASE_URL),
  /** Signs the session cookie. Required, no default: a forgotten secret stops the API. */
  SESSION_SECRET: z.string().min(MIN_SESSION_SECRET_LENGTH),
  /** Required, no default (ADR-0001): only here, never in the code, the front or an image. */
  ANTHROPIC_API_KEY: z.string().min(1),
  /** Required, never written in the code (ADR-0001): the choice comes after tests, with an ADR. */
  LLM_MODEL: z.enum(LLM_MODELS),
  /** Sent on every call, so that a change of model never changes it silently. */
  LLM_EFFORT: z.enum(LLM_EFFORTS).default('medium'),
  /** The course-materials MCP server (n° 20), started by `npm run start:http -w apps/mcp-server`. */
  MCP_SERVER_URL: z
    .url({ protocol: /^https?$/ })
    // The token travels with every request: only to the address the server listens on (ADR-0002).
    .refine((url) => new URL(url).hostname === '127.0.0.1', {
      message: 'The MCP server listens on 127.0.0.1 only',
    })
    .default('http://127.0.0.1:3001/mcp')
    .transform((url) => new URL(url)),
  /** Required, no default: the bearer token of apps/mcp-server/.env, the same value. */
  MCP_SERVER_TOKEN: z.string().min(MCP_SERVER_TOKEN_MIN_LENGTH),
});

export type AppConfig = z.infer<typeof AppConfigSchema>;
