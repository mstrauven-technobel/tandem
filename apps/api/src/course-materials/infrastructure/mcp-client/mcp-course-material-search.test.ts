// The MCP adapter against a stand-in course-materials server: the same tool name and schemas as
// apps/mcp-server, behind the same `createMcpHandler`. Its requests go to the handler through the
// `fetch` it is given: real Streamable HTTP messages, no socket. What this proves is the round trip
// (era, token, arguments, `structuredContent` checked by the schema, content kept raw); the stand-in
// filters like the fake, and the real ranking and version filter are tested in apps/mcp-server.
import type { FetchLike } from '@modelcontextprotocol/client';
import { createMcpHandler, McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import {
  CourseMaterialSearchQuerySchema,
  CourseMaterialSearchResultSchema,
  type CourseMaterialSearchQuery,
} from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { CourseMaterialsUnavailableError } from '../../application/course-material-search.js';
import { courseMaterialSearchContract } from '../../testing/course-material-search.contract.js';
import {
  toFoundSection,
  type SearchableSection,
} from '../../testing/fake-course-material-search.js';
import { McpCourseMaterialSearch } from './mcp-course-material-search.js';

const TOKEN = 'a-test-token-of-at-least-32-characters';
const URL_OF_SERVER = new URL('http://127.0.0.1:3001/mcp');

type Answer = (query: CourseMaterialSearchQuery) => CallToolResult | Promise<CallToolResult>;

/** The tool as the real server declares it (with `outputSchema` unless told otherwise). */
function standInServer(answer: Answer, { withOutputSchema = true } = {}): McpServer {
  const server = new McpServer({ name: 'course-materials', version: '0.1.0' });
  server.registerTool(
    'search_course_materials',
    {
      inputSchema: CourseMaterialSearchQuerySchema,
      ...(withOutputSchema && { outputSchema: CourseMaterialSearchResultSchema }),
    },
    (query) => answer(query),
  );
  return server;
}

/** The sections of the training, as the real server finds them (ranking aside). */
const answerFrom =
  (sections: readonly SearchableSection[]): Answer =>
  ({ trainingCode, limit }) => ({
    content: [{ type: 'text', text: 'framed text' }],
    structuredContent: {
      sections: sections
        .filter((section) => section.trainingCode === trainingCode)
        .slice(0, limit)
        .map(toFoundSection),
    },
  });

/** A `fetch` that hands each request to the stand-in, and keeps the requests it saw. */
function inMemoryFetch(server: () => McpServer, seen: Request[] = []): FetchLike {
  const handler = createMcpHandler(server, { legacy: 'reject' });
  return (url, init) => {
    const request = new Request(url, init);
    seen.push(request);
    return handler.fetch(request);
  };
}

const searchOn = (server: () => McpServer, seen?: Request[], timeoutMs?: number) =>
  new McpCourseMaterialSearch({
    url: URL_OF_SERVER,
    token: TOKEN,
    fetch: inMemoryFetch(server, seen),
    timeoutMs,
  });

courseMaterialSearchContract('McpCourseMaterialSearch', (sections) =>
  searchOn(() => standInServer(answerFrom(sections))),
);

describe('McpCourseMaterialSearch', () => {
  const query = { notion: 'boucle while', trainingCode: 'DEV' } as const;

  it('sends the token on every request, to the configured URL', async () => {
    const seen: Request[] = [];
    await searchOn(() => standInServer(answerFrom([])), seen).searchSections(query, 5);

    expect(seen.length).toBeGreaterThan(0);
    for (const request of seen) {
      expect(request.url).toBe(URL_OF_SERVER.href);
      expect(request.headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    }
  });

  it('is unavailable when the search fails on the server', async () => {
    const search = searchOn(() =>
      standInServer(() => ({
        isError: true,
        content: [{ type: 'text', text: 'The course materials cannot be read right now.' }],
      })),
    );

    await expect(search.searchSections(query, 5)).rejects.toBeInstanceOf(
      CourseMaterialsUnavailableError,
    );
  });

  it('is unavailable when the server cannot be reached', async () => {
    const search = new McpCourseMaterialSearch({
      url: URL_OF_SERVER,
      token: TOKEN,
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });

    await expect(search.searchSections(query, 5)).rejects.toBeInstanceOf(
      CourseMaterialsUnavailableError,
    );
  });

  it('is unavailable when the server does not answer in time', async () => {
    const search = searchOn(
      () => standInServer(() => new Promise<CallToolResult>(() => undefined)),
      undefined,
      50,
    );

    await expect(search.searchSections(query, 5)).rejects.toBeInstanceOf(
      CourseMaterialsUnavailableError,
    );
  });

  it('is unavailable when the answer does not match the schema, as data from another process', async () => {
    // Without outputSchema, nothing on the server side checks what it sends.
    const search = searchOn(() =>
      standInServer(
        () => ({
          content: [{ type: 'text', text: 'framed text' }],
          structuredContent: { sections: [{ materialId: 'dev-loops', version: 0 }] },
        }),
        { withOutputSchema: false },
      ),
    );

    const error: unknown = await search.searchSections(query, 5).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(CourseMaterialsUnavailableError);
    expect((error as Error).cause).toBeInstanceOf(ZodError);
  });

  it('refuses a search the server would refuse before any request, as a fault of the caller', async () => {
    const seen: Request[] = [];
    const search = searchOn(() => standInServer(answerFrom([])), seen);

    await expect(
      search.searchSections({ notion: 'b', trainingCode: 'DEV' }, 5),
    ).rejects.toBeInstanceOf(ZodError);
    expect(seen).toHaveLength(0);
  });
});
