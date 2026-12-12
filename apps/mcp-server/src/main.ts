// `npm run start -w apps/mcp-server`: the course-materials server over stdio, started by Claude
// Desktop (CA10). Needs the indexed materials (`npm run index -w tools/indexer`), ChromaDB
// (`docker compose up -d`) and the downloaded model.
// stdout carries the protocol: anything written there breaks it, so log only to stderr.
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { courseMaterialsServerFactory } from './course-materials-server.js';
import { openDependencies } from './dependencies.js';

serveStdio(courseMaterialsServerFactory(await openDependencies()));
console.error('course-materials MCP server ready on stdio');
