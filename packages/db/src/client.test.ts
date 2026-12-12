// A database opened read-only refuses every write, whatever the code does (MCP server, ADR-0013).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from './client.js';
import { applyMigrations } from './testing/apply-migrations.js';

const tempDir = mkdtempSync(join(tmpdir(), 'tandem-client-'));

afterAll(() => rmSync(tempDir, { recursive: true, force: true }));

describe('createPrismaClient', () => {
  it('opens a database that refuses every write when asked to be read-only', async () => {
    const file = join(tempDir, 'readonly.db');
    applyMigrations(file);
    const readonly = createPrismaClient(`file:${file}`, { readonly: true });

    await expect(readonly.training.findMany()).resolves.toEqual([]);
    await expect(
      readonly.training.create({ data: { code: 'DEV', label: 'Développeur' } }),
    ).rejects.toThrow(/readonly/i);
    await readonly.$disconnect();
  });
});
