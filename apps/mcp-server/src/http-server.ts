// Streamable HTTP for the API (n° 20, ADR-0002): the same factory as stdio, behind three guards.
// The server listens on 127.0.0.1 only; these guards stop what can still reach it from the machine.
import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import {
  localhostHostValidation,
  localhostOriginValidation,
  toNodeHandler,
} from '@modelcontextprotocol/node';
import { createMcpHandler, type McpServer } from '@modelcontextprotocol/server';

export const MCP_PATH = '/mcp';

/** A shared secret, compared in constant time: the time taken does not tell how much matched. */
function hasToken(request: IncomingMessage, expected: Buffer): boolean {
  const header = request.headers.authorization ?? '';
  const given = Buffer.from(header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function createCourseMaterialsHttpServer(factory: () => McpServer, token: string): Server {
  // Our only HTTP client is the API, pinned to the 2026-07-28 era (ADR-0002): no 2025-era
  // fallback.
  const handler = toNodeHandler(createMcpHandler(factory, { legacy: 'reject' }));
  // DNS rebinding: a web page could reach 127.0.0.1 through a name of its own (Host), or call it
  // from the browser (Origin). Both guards answer 403 themselves.
  const validHost = localhostHostValidation();
  const validOrigin = localhostOriginValidation();
  const expected = Buffer.from(token);

  return createServer((request, response) => {
    if (!validHost(request, response) || !validOrigin(request, response)) return;
    if (!hasToken(request, expected)) {
      response.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end();
      return;
    }
    // The path without its query string; never parsed as a URL, which could throw on odd input.
    if ((request.url ?? '').split('?')[0] !== MCP_PATH) {
      response.writeHead(404).end();
      return;
    }
    void handler(request, response);
  });
}
