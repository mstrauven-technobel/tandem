// A real SQLite database for the tests of the API (ADR-0007): migrated in a temporary folder,
// deleted by `delete()`.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrismaClient, type PrismaClient } from '@tandem/db';
import { applyMigrations } from '@tandem/db/testing';

export interface TemporaryDatabase {
  prisma: PrismaClient;
  delete(): Promise<void>;
}

export function createTemporaryDatabase(): TemporaryDatabase {
  const dir = mkdtempSync(join(tmpdir(), 'tandem-api-'));
  const file = join(dir, 'test.db');
  applyMigrations(file);
  const prisma = createPrismaClient(`file:${file}`);
  return {
    prisma,
    async delete() {
      try {
        await prisma.$disconnect();
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}
