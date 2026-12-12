// `npm run start -w apps/mcp-server`: the course-materials server over stdio, started by Claude
// Desktop (CA10). Needs the indexed materials (`npm run index -w tools/indexer`), ChromaDB
// (`docker compose up -d`) and the downloaded model.
// stdout carries the protocol: anything written there breaks it, so log only to stderr.
import { join } from 'node:path';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createPrismaClient } from '@tandem/db';
import { createLocalEmbedder } from '@tandem/embeddings';
import { createChromaVectorStore } from '@tandem/vector-store';
import { courseMaterialsServerFactory } from './course-materials-server.js';

// The same database as the other scripts. Claude Desktop starts the server from a folder of its
// own: a relative path would point elsewhere, so the default is absolute.
const url =
  process.env.DATABASE_URL ??
  `file:${join(import.meta.dirname, '..', '..', '..', 'packages', 'db', 'dev.db')}`;

const prisma = createPrismaClient(url, { readonly: true });
const vectorStore = await createChromaVectorStore({ embedder: await createLocalEmbedder() });
serveStdio(courseMaterialsServerFactory({ prisma, vectorStore }));
console.error('course-materials MCP server ready on stdio');
