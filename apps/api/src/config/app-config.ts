// The configuration of the API, read from the environment (and `.env`, never versioned) and checked
// once at start: the API refuses to start on a missing or invalid value (ADR-0008).
import { z } from 'zod';
import { DOCUMENT_LIMITS } from '../course-materials/domain/document-extraction.js';

/**
 * Below about 3 MB of heap, V8 stops the whole process, not only the PDF reader (ADR-0005).
 * 32 MB leaves a wide margin; the default stays at 64 MB.
 */
export const MIN_PDF_READER_HEAP_MB = 32;

export const AppConfigSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  /** The only origin allowed by CORS: the Angular front. */
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).default('http://localhost:4200'),
  PDF_READER_MAX_HEAP_MB: z.coerce
    .number()
    .int()
    .min(MIN_PDF_READER_HEAP_MB)
    .default(DOCUMENT_LIMITS.maxHeapMb),
});

export type AppConfig = z.infer<typeof AppConfigSchema>;
