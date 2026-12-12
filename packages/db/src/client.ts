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
