// The adapter of CourseMaterialSearch: the API as an MCP client of the course-materials server
// (n° 20). A new client per search: the API starts and keeps running whether the server is up or
// not, and a search during a restart only fails that search.
import {
  Client,
  StreamableHTTPClientTransport,
  type FetchLike,
} from '@modelcontextprotocol/client';
import {
  CourseMaterialSearchQuerySchema,
  CourseMaterialSearchResultSchema,
  type FoundSection,
} from '@tandem/schemas';
import {
  CourseMaterialsUnavailableError,
  type CourseMaterialSearch,
  type MaterialSectionQuery,
} from '../../application/course-material-search.js';

/** A search embeds one query and reads ChromaDB: seconds at worst, not the SDK's default minute. */
const SEARCH_TIMEOUT_MS = 15_000;

export interface McpServerAccess {
  /** `MCP_SERVER_URL`: on 127.0.0.1 (ADR-0002). */
  url: URL;
  /** `MCP_SERVER_TOKEN`: the bearer token the server expects. */
  token: string;
  /** The real `fetch` when absent; the tests send the requests to the handler in memory. */
  fetch?: FetchLike;
  timeoutMs?: number;
}

export class McpCourseMaterialSearch implements CourseMaterialSearch {
  constructor(private readonly server: McpServerAccess) {}

  async searchSections(
    { notion, trainingCode }: MaterialSectionQuery,
    limit: number,
  ): Promise<FoundSection[]> {
    // Checked before any request: a search the server would refuse is a fault of the caller (500),
    // never "unavailable".
    const query = CourseMaterialSearchQuerySchema.parse({ query: notion, trainingCode, limit });
    const timeout = this.server.timeoutMs ?? SEARCH_TIMEOUT_MS;
    // Both sides are ours: the 2026-07-28 era, no negotiation, no fallback (ADR-0002).
    const client = new Client(
      { name: 'tandem-api', version: '0.1.0' },
      { versionNegotiation: { mode: { pin: '2026-07-28' } } },
    );
    try {
      await client.connect(
        new StreamableHTTPClientTransport(this.server.url, {
          requestInit: { headers: { Authorization: `Bearer ${this.server.token}` } },
          fetch: this.server.fetch,
        }),
        { timeout },
      );
      const result = await client.callTool(
        { name: 'search_course_materials', arguments: query },
        { timeout },
      );
      if (result.isError) {
        // The server's message is neutral (never an internal error); kept as the cause only.
        const [block] = result.content;
        throw new Error(block?.type === 'text' ? block.text : 'search_course_materials failed');
      }
      // Another process answers: its data is checked like any data from outside.
      return CourseMaterialSearchResultSchema.parse(result.structuredContent).sections;
    } catch (error) {
      // Stopped, too slow, failing or answering wrong: the same closed answer for the trainer.
      throw new CourseMaterialsUnavailableError({ cause: error });
    } finally {
      await client.close();
    }
  }
}
