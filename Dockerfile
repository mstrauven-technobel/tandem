# The Node image of the monorepo for the demo (ADR-0018): the API, the MCP server and, from
# increment 4, the init service run from it, each with its own command. Built by compose.demo.yaml.
#
# Debian, not Alpine: onnxruntime-node (run by Transformers.js) ships Linux binaries for glibc only.
# 24.24.0 pinned by digest (amd64 and arm64, checked on 2026-12-16).
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

# Prisma's migration engine looks for OpenSSL, which the slim image does not have.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# The manifests first: `npm ci` is only run again when a dependency changes, not on every edit of
# the code. The workspaces' package.json are needed for npm to link them.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/mcp-server/package.json apps/mcp-server/
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/embeddings/package.json packages/embeddings/
COPY packages/schemas/package.json packages/schemas/
COPY packages/untrusted-content/package.json packages/untrusted-content/
COPY packages/vector-store/package.json packages/vector-store/
COPY tools/indexer/package.json tools/indexer/
# Installed here, for Linux: the node_modules of a Windows machine would not run (native binaries).
# The install scripts allowed are those of `allowScripts` in package.json.
RUN npm ci

COPY . .
# The Prisma client is generated, never versioned (.dockerignore keeps the local one out).
RUN npm run generate -w packages/db

# Mount points of the demo's volumes. A new named volume takes the owner of the folder it is mounted
# on: owned by `node`, they stay writable by the processes below.
RUN mkdir -p /data /secrets /app/models && chown node:node /data /secrets /app/models

# The API and the MCP server are run by tsx, without compiling (ADR-0008): the image holds the whole
# monorepo, dev dependencies included.
USER node
