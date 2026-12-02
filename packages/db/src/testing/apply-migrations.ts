// Test helper: applies the real migrations, in order, to a SQLite file.
// Uses Node's built-in SQLite (`node:sqlite`): typed by @types/node, it avoids adding
// @types/better-sqlite3 for a test helper.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const migrationsDir = join(import.meta.dirname, '..', '..', 'prisma', 'migrations');

export function applyMigrations(file: string): void {
  const db = new DatabaseSync(file);
  try {
    const migrations = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const migration of migrations) {
      db.exec(readFileSync(join(migrationsDir, migration, 'migration.sql'), 'utf8'));
    }
  } finally {
    db.close();
  }
}
