// `npm run studio -w packages/db`: opens Prisma Studio on the same database as the other scripts.
// Prisma Studio 7 rejects a relative SQLite URL such as `file:./dev.db` (and a Windows path read as
// a "c:" protocol): it is given an absolute `file:///C:/...` URL instead.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const databaseUrl = process.env.DATABASE_URL ?? 'file:./dev.db';
const studioUrl = pathToFileURL(resolve(databaseUrl.replace(/^file:/, ''))).href;

// The Prisma CLI is run with Node directly, without a shell: the URL is passed as a plain argument.
const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
const { status } = spawnSync(process.execPath, [prismaCli, 'studio', '--url', studioUrl], {
  stdio: 'inherit',
});
process.exitCode = status ?? 1;
