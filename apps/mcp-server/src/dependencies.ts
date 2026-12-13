// What the server reads, shared by its two entry points (stdio and HTTP).
import { join } from 'node:path';
import { createPrismaClient } from '@tandem/db';
import { createLocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore } from '@tandem/vector-store';
import type { CourseMaterialsServerDependencies } from './course-materials-server.js';

/**
 * The same database as the other scripts, opened read-only: the closed scope (ADR-0013) does not
 * rest on the code alone. Claude Desktop starts the server from a folder of its own: a relative
 * path would point elsewhere, so the default is absolute.
 */
export async function openDependencies(): Promise<CourseMaterialsServerDependencies> {
  const url =
    process.env.DATABASE_URL ??
    `file:${join(import.meta.dirname, '..', '..', '..', 'packages', 'db', 'dev.db')}`;
  return {
    prisma: createPrismaClient(url, { readonly: true }),
    vectorStore: await createChromaVectorStore({ embedder: await createLocalEmbedder() }),
  };
}
