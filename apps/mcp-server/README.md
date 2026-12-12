# course-materials MCP server

Read-only access to the Technobel course materials and competency framework (ADR-0002, ADR-0013).

- Tools: `search_course_materials`, `list_course_materials`, `get_course_material`, `get_competencies`.
- Resources: `material://{materialId}`, `competencies://{trainingCode}`, `template://course-material`.

Before starting it: seeded database, indexed materials (`npm run index -w tools/indexer`), ChromaDB running (`docker compose up -d`) and the model downloaded.

## Claude Desktop

Add the server to `claude_desktop_config.json` (Settings → Developer → Edit Config), with the absolute paths of this checkout, then restart Claude Desktop:

```json
{
  "mcpServers": {
    "course-materials": {
      "command": "node",
      "args": [
        "C:/Users/Student/tandem/node_modules/tsx/dist/cli.mjs",
        "C:/Users/Student/tandem/apps/mcp-server/src/main.ts"
      ]
    }
  }
}
```

`npm run start` is not used here: npm prints its own lines on stdout, which carries the protocol.

## Try it

`npx @modelcontextprotocol/inspector node node_modules/tsx/dist/cli.mjs apps/mcp-server/src/main.ts` opens an interactive UI (downloads the inspector).
