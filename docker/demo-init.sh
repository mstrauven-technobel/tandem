#!/bin/sh
# The demo's init service (ADR-0018): prepares everything the API and the MCP server need, on every
# start. Each step is skipped when it is already done, so a second start changes nothing.
# Any failure stops here (set -e): the API and the MCP server then do not start.
set -eu

# 1. Internal secrets, generated once for this installation, never written in the repository.
#    Hex: only [0-9a-f], so the file is safe to load with `.` in a shell.
if [ ! -f /secrets/demo.env ]; then
  umask 077 # the file is readable by its owner only (0600)
  printf 'SESSION_SECRET=%s\nMCP_SERVER_TOKEN=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > /secrets/demo.env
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
