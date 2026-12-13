# @tandem/api

The Tandem API: a NestJS modular monolith (ADR-0008), started by tsx without a build step.

## Before the first start

The API checks everything it needs when it starts, and refuses to start if something is missing.
Run these once, from the root of the repository:

1. `npm install`
2. `docker compose up -d`: ChromaDB, on `127.0.0.1:8000`.
3. `npm run models:download -w packages/embeddings`: the embedding model, into `models/`. After
   this, nothing is downloaded again: the API never reaches the network for the model.
4. `npm run migrate:dev -w packages/db`, then `npm run seed -w packages/db`: the SQLite database,
   its migrations applied, and its fictional data.
5. `npm run index -w tools/indexer`: the course materials and the teaching methods, into ChromaDB.
6. A `SESSION_SECRET` of at least 32 characters, in `apps/api/.env` (never versioned) or in the
   environment.
7. The same `MCP_SERVER_TOKEN` (32 characters at least) in `apps/api/.env` and
   `apps/mcp-server/.env`: the API reads the course materials through the MCP server (n° 20).

Then, in two terminals: `npm run start:http -w apps/mcp-server`, then `npm run start -w apps/api`.
The API starts without the MCP server, but every generation answers `503 COURSE_MATERIALS_UNAVAILABLE` until it runs.

## Configuration

Read from the environment and from `apps/api/.env`, checked by `AppConfigSchema`
(`src/config/app-config.ts`).

| Variable | Default | Role |
|---|---|---|
| `SESSION_SECRET` | none: required | Signs the session cookie (ADR-0009) |
| `PORT` | `3000` | Port of the API, on `127.0.0.1` only |
| `WEB_ORIGIN` | `http://localhost:4200` | The only origin allowed by CORS and the origin guard |
| `DATABASE_URL` | `packages/db/dev.db` | The SQLite database, the same as the other scripts |
| `PDF_READER_MAX_HEAP_MB` | `64` (32 at least) | Heap of the PDF reader worker (ADR-0005) |
| `MCP_SERVER_TOKEN` | none: required | Bearer token of the course-materials MCP server, the same value on both sides |
| `MCP_SERVER_URL` | `http://127.0.0.1:3001/mcp` | The course-materials MCP server, on `127.0.0.1` only (ADR-0002) |

## When the API does not start

| Message | Cause | What to do |
|---|---|---|
| `The embedding model is not in …: run npm run models:download -w packages/embeddings` | The model was never downloaded, or `models/` was removed | Run the command it gives |
| `Cannot open the ChromaDB collection … at 127.0.0.1:8000 (is docker compose up -d running?)` | ChromaDB is not running | `docker compose up -d`, then start the API again |
| `The ChromaDB collection … uses the … distance, not cosine` | A collection was created by hand with another distance | Delete that collection, then index again (`npm run index -w tools/indexer`) |
| `Config validation error: SESSION_SECRET: …` | The secret is missing or too short | Set it, as in step 6 above |
| `Config validation error: MCP_SERVER_TOKEN: …` | The token is missing or too short | Set it, as in step 7 above |
| `Config validation error: MCP_SERVER_URL: …` | Not on `127.0.0.1`, where the MCP server listens | Keep `127.0.0.1`; change the port only |

The API does not start without ChromaDB on purpose: an API that started without it would only fail
later, on the first import or the first search.

## Recovery after the loss of the ChromaDB volume

The index lives in the Docker volume `chroma-data`. It is lost only by `docker compose down -v`,
which is never run without the dev's consent. If it happens, the API still starts (it creates
empty collections), but nothing is found any more, and SQLite still lists the imported documents
(ADR-0005, revision of 2026-12-07).

1. `docker compose up -d`.
2. Index the course materials and the teaching methods again: `npm run index -w tools/indexer`.
3. Imported documents (`reference_documents`): SQLite still knows them, so importing the same PDF
   again answers `ALREADY_INDEXED` and indexes nothing. For each one:
   1. withdraw it: `npm run studio -w packages/db`, table `reference_documents`, set `deleted_at`
      to the current date, then save;
   2. import the same PDF again (`POST /reference-documents`, same training): the answer is
      `REACTIVATED`, with the same document id and the first title, and its chunks are indexed
      again.

A route to withdraw a document will replace step 3.1.

## Scripts

| Command | Effect |
|---|---|
| `npm run start -w apps/api` | Starts the API (tsx) |
| `npm run test -w apps/api` | Unit and HTTP tests: fake ChromaDB, no model, no network |
| `npm run test:integration -w apps/api` | The indexing worker against the real ChromaDB and the real model, in throwaway collections |
| `npm run typecheck -w apps/api` | `tsc --noEmit` |
