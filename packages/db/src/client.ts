import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from './generated/prisma/client.js';

/**
 * Prisma 7 talks to SQLite through a driver adapter (better-sqlite3).
 *
 * Foreign keys: SQLite leaves them off by default, but better-sqlite3 is compiled with
 * SQLITE_DEFAULT_FOREIGN_KEYS=1, so every connection enforces them. The tests check it.
 *
 * `url` is a file path such as `file:./dev.db`, relative to the current directory. The file must
 * already exist (created by the migrations): a wrong path fails at once instead of silently
 * opening a new, empty database.
 *
 * `readonly`: SQLite itself refuses every write. The MCP server opens the database this way, so its
 * read-only scope (ADR-0013) does not rest on its code alone.
 */
export function createPrismaClient(
  url: string,
  { readonly = false }: { readonly?: boolean } = {},
): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url, fileMustExist: true, readonly }),
  });
}

/**
 * Makes SQLite overwrite what it deletes with zeros (`PRAGMA secure_delete`). Without it, a deleted
 * group stays readable in the file until its page is reused: the purge and the deletion of a group
 * would only hide the profile (data minimisation). The pragma lasts as long as the connection, and
 * the adapter keeps one connection per client: call it once, right after creating the client.
 */
export async function enableSecureDelete(prisma: PrismaClient): Promise<void> {
  // A pragma answers with a row: $queryRaw, not $executeRaw.
  const [row] = await prisma.$queryRaw<{ secure_delete: bigint }[]>`PRAGMA secure_delete = ON`;
  if (row?.secure_delete !== 1n) throw new Error('SQLite did not turn secure_delete on');
}
