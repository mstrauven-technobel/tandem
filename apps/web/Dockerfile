# The front's image for the demo (ADR-0018), built from the root of the repository
# (compose.demo.yaml): the front imports @tandem/schemas, another workspace.
#
# Stage 1 builds the Angular app with Node; stage 2 keeps only its files, served by nginx. Neither
# Node nor node_modules end up in the image that runs.

# 24.24.0 pinned by digest, as the Node image of the API (amd64 and arm64, checked on 2026-12-16).
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS build

WORKDIR /app
# The manifests first, so that `npm ci` only runs again when a dependency changes.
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
RUN npm ci

COPY . .
# No question about usage statistics: there is nobody to answer it during a build.
ENV NG_CLI_ANALYTICS=false
RUN npm run build -w apps/web

# Official nginx image that runs without root (uid 101), stable 1.30 branch, pinned by digest
# (amd64 and arm64, checked on 2026-12-16).
FROM nginxinc/nginx-unprivileged:1.30-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
# The front's index.html replaces the welcome page of nginx.
COPY --from=build /app/apps/web/dist/web/browser/ /usr/share/nginx/html/
