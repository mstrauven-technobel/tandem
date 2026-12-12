// The HTTP guards, with a real MCP client over loopback (127.0.0.1, port chosen by the system).
// A one-tool server stands for the factory: the transport does not depend on what it serves,
// and the tools themselves are tested in memory (course-materials-server.test.ts).
import { request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { McpServer } from '@modelcontextprotocol/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createCourseMaterialsHttpServer, MCP_PATH } from './http-server.js';

const TOKEN = 'a-test-token-of-at-least-32-characters';

const factory = () => {
  const server = new McpServer({ name: 'course-materials', version: '0.1.0' });
  server.registerTool(
    'echo',
    { inputSchema: z.strictObject({ text: z.string() }) },
    ({ text }) => ({
      content: [{ type: 'text', text }],
    }),
  );
  return server;
};

let server: Server;
let url: URL;

beforeAll(async () => {
  server = createCourseMaterialsHttpServer(factory, TOKEN);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}${MCP_PATH}`);
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

/** The client as the API will build it: the 2026-07-28 era pinned (ADR-0002), the token sent. */
async function connect(token: string): Promise<Client> {
  const client = new Client(
    { name: 'test', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } },
  );
  await client.connect(
    new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

/**
 * A raw request, to send the headers a client would not. `node:http` rather than `fetch`, which
 * silently replaces a `Host` header with the real one.
 */
const post = (headers: Record<string, string>, path = MCP_PATH) =>
  new Promise<{ status: number; wwwAuthenticate?: string }>((resolve, reject) => {
    const outgoing = request(
      new URL(path, url),
      { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers } },
      (response) => {
        response.resume();
        resolve({
          status: response.statusCode ?? 0,
          wwwAuthenticate: response.headers['www-authenticate'],
        });
      },
    );
    outgoing.on('error', reject);
    outgoing.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'server/discover' }));
  });

describe('course-materials over Streamable HTTP', () => {
  it('serves a client that sends the token', async () => {
    const client = await connect(TOKEN);
    const result = await client.callTool({ name: 'echo', arguments: { text: 'boucle while' } });
    expect(result.content).toEqual([{ type: 'text', text: 'boucle while' }]);
    await client.close();
  });

  it.each([
    ['no token', {}],
    ['a wrong token of the same length', { Authorization: `Bearer ${'x'.repeat(TOKEN.length)}` }],
    ['a shorter token', { Authorization: 'Bearer a-test-token' }],
    ['the token without the Bearer scheme', { Authorization: TOKEN }],
  ])('answers 401 to a request with %s', async (_case, headers) => {
    const response = await post(headers);
    expect(response.status).toBe(401);
    expect(response.wwwAuthenticate).toBe('Bearer');
  });

  it('refuses a client with a wrong token', async () => {
    await expect(connect('x'.repeat(TOKEN.length))).rejects.toThrow();
  });

  it('refuses a 2025-era client: the API pins the 2026-07-28 era', async () => {
    const legacy = new Client({ name: 'test', version: '1.0.0' });
    await expect(
      legacy.connect(
        new StreamableHTTPClientTransport(url, {
          requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } },
        }),
      ),
    ).rejects.toThrow();
  });

  it('answers 403 to a Host that is not local (DNS rebinding), even with the token', async () => {
    const response = await post({ Authorization: `Bearer ${TOKEN}`, Host: 'evil.example.com' });
    expect(response.status).toBe(403);
  });

  it('answers 403 to a web page of another site (Origin), even with the token', async () => {
    const response = await post({
      Authorization: `Bearer ${TOKEN}`,
      Origin: 'https://evil.example.com',
    });
    expect(response.status).toBe(403);
  });

  it('answers 404 outside the MCP path', async () => {
    const response = await post({ Authorization: `Bearer ${TOKEN}` }, '/other');
    expect(response.status).toBe(404);
  });
});
