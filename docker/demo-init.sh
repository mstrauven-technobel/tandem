#!/bin/sh
# The demo's init service (ADR-0018): prepares everything the API and the MCP server need, on every
# start. Each step is skipped when it is already done, so a second start changes nothing.
# Any failure stops here (set -e): the API and the MCP server then do not start.
set -eu

# 1. Internal secrets, generated once for this installation, never written in the repository.
#    Hex: only [0-9a-f], so the file is safe to load with `.` in a shell.
#    Each secret goes into a variable first: a failed assignment stops the script (set -e), which a
#    failed $(...) inside printf's arguments would not. Written to a temporary file, then renamed:
#    an interrupted run never leaves a partial demo.env that the next start would keep.
if [ ! -f /secrets/demo.env ]; then
  session_secret=$(openssl rand -hex 32)
  mcp_server_token=$(openssl rand -hex 32)
  # umask in a subshell, so it applies to this file only: readable by its owner alone (0600).
  (
    umask 077
    printf 'SESSION_SECRET=%s\nMCP_SERVER_TOKEN=%s\n' "$session_secret" "$mcp_server_token" > /secrets/demo.env.part
  )
  mv /secrets/demo.env.part /secrets/demo.env
  echo "Internal secrets generated"
else
  echo "Internal secrets already there"
fi

# 2. Embedding model: skips the files already downloaded and verified (SHA-256).
npm run models:download -w packages/embeddings

# 3. Migrations: applied, never created.
npm run migrate:deploy -w packages/db

# 4. Seed: only into an empty database.
npm run seed -w packages/db -- --skip-if-seeded

# 5. Course materials and teaching methods into SQLite and ChromaDB (can be run again).
npm run index -w tools/indexer

echo "Demo ready"
