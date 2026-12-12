// `npm run start:http -w apps/mcp-server`: the course-materials server over Streamable HTTP, read
// by the API (n° 20). Same needs as stdio, plus apps/mcp-server/.env (see .env.example).
import { z } from 'zod';
import { courseMaterialsServerFactory } from './course-materials-server.js';
import { openDependencies } from './dependencies.js';
import { createCourseMaterialsHttpServer, MCP_PATH } from './http-server.js';

const config = z
  .object({
    // The same value goes into the API's .env: it is how the server knows the caller.
    MCP_SERVER_TOKEN: z.string().min(32),
    MCP_SERVER_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  })
  .parse(process.env);

const server = createCourseMaterialsHttpServer(
  courseMaterialsServerFactory(await openDependencies()),
  config.MCP_SERVER_TOKEN,
);
// Loopback only (ADR-0002): never reachable from another machine.
server.listen(config.MCP_SERVER_PORT, '127.0.0.1', () => {
  console.error(
    `course-materials MCP server ready on http://127.0.0.1:${config.MCP_SERVER_PORT}${MCP_PATH}`,
  );
});
