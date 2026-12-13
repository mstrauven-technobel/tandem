# course-materials MCP server

Read-only access to the Technobel course materials and competency framework (ADR-0002, ADR-0013).

- Tools: `search_course_materials`, `list_course_materials`, `get_course_material`, `get_competencies`.
- Resources: `material://{materialId}`, `competencies://{trainingCode}`, `template://course-material`.

The server opens the database read-only. Before starting it: seeded database, indexed materials (`npm run index -w tools/indexer`), ChromaDB running (`docker compose up -d`) and the model downloaded.

## Claude Desktop

Add the server to `claude_desktop_config.json` (Settings → Developer → Edit Config), replacing `<checkout>` with the absolute path of this repository (forward slashes), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "course-materials": {
      "command": "node",
      "args": [
        "<checkout>/node_modules/tsx/dist/cli.mjs",
        "<checkout>/apps/mcp-server/src/main.ts"
      ]
    }
  }
}
```

`npm run start` is not used here: npm prints its own lines on stdout, which carries the protocol.

## Streamable HTTP (for the API)

`npm run start:http -w apps/mcp-server` serves the same tools on `http://127.0.0.1:3001/mcp`. Copy `.env.example` to `.env` and set `MCP_SERVER_TOKEN` first: the server refuses to start without it, and the API sends the same value.

- Listens on `127.0.0.1` only.
- `403` when the `Host` or `Origin` is not local (DNS rebinding), `401` without the bearer token.
- Only clients of the 2026-07-28 era: the API pins it (ADR-0002).

Over HTTP only, `search_course_materials` also returns its sections as data (`structuredContent`, raw content) for the API, which frames them itself; its text block stays the framed rendering. On stdio there is no `structuredContent`: a host could hand that raw JSON to its model.

## Try it

`npx @modelcontextprotocol/inspector@2.19.0 node node_modules/tsx/dist/cli.mjs apps/mcp-server/src/main.ts` opens an interactive UI (downloads the inspector, version pinned: check for a newer one before use).
