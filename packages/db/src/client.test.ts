// A database opened read-only refuses every write, whatever the code does (MCP server, ADR-0013),
// and a database with secure_delete keeps nothing of what it deletes.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient, enableSecureDelete } from './client.js';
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

describe('enableSecureDelete', () => {
  it('leaves nothing of a deleted row in the file', async () => {
    const file = join(tempDir, 'secure-delete.db');
    applyMigrations(file);
    const prisma = createPrismaClient(`file:${file}`);
    await enableSecureDelete(prisma);
    const marker = 'Purged-Marker-7f3a';

    const { id } = await prisma.trainer.create({
      data: { displayName: marker, maxTheoryBlockMin: 45, dayLengthMin: 420, breakEveryMin: 90 },
    });
    expect(readFileSync(file).includes(marker)).toBe(true);
    await prisma.trainer.delete({ where: { id } });
    await prisma.$disconnect();

    expect(readFileSync(file).includes(marker)).toBe(false);
  });
});
