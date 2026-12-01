import { defineConfig } from 'prisma/config';

// Prisma 7 no longer reads `.env` by itself. The SQLite file is not a secret: a local default is
// enough in V1, and DATABASE_URL can still override it.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? 'file:./dev.db' },
});
