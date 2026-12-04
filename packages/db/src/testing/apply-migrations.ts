// Test helper: applies the real migrations, in order, to a SQLite file.
// Uses Node's built-in SQLite (`node:sqlite`): typed by @types/node, it avoids adding
// @types/better-sqlite3 for a test helper.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const migrationsDir = join(import.meta.dirname, '..', '..', 'prisma', 'migrations');

/**
 * Folder names of the migrations to apply, both bounds included. A test that checks how a migration
 * copies existing rows applies the migrations before it, inserts rows, then applies the rest.
 */
export interface MigrationRange {
  from?: string;
  to?: string;
}

export function applyMigrations(file: string, { from, to }: MigrationRange = {}): void {
  const db = new DatabaseSync(file);
  try {
    // The folder names start with a timestamp: sorting them gives the order Prisma applies them in.
    const migrations = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
      .filter((name) => (from === undefined || name >= from) && (to === undefined || name <= to));
    for (const migration of migrations) {
      db.exec(readFileSync(join(migrationsDir, migration, 'migration.sql'), 'utf8'));
    }
  } finally {
    db.close();
  }
}
