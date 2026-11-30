---
paths:
  - "compose*.yaml"
  - "**/Dockerfile"
  - "**/.dockerignore"
---

# Docker (Tandem)

Skills de référence : `docker-project-foundations`, `docker-compose-patterns`, `docker-build-strategies`. Ces règles priment sur eux.

- Fichier : `compose.yaml` à la racine (pas `docker-compose.yml`).
- V1 : seul **ChromaDB** est conteneurisé au départ (image à version figée, volume nommé, `healthcheck`, port publié sur `127.0.0.1` uniquement). L'API et le serveur MCP ne sont conteneurisés que si un ADR le décide.
- SQLite est un fichier, pas un service : pas de conteneur de base de données.
- Secrets (`ANTHROPIC_API_KEY`…) : uniquement via `.env`, jamais dans `compose.yaml`, une image, un `ARG` ou un `ENV`.
- Embeddings calculés localement : aucun service ne doit appeler une API externe d'embeddings.
- Si l'API est conteneurisée, Puppeteer a besoin de Chromium dans l'image : en faire un point de l'ADR (taille d'image, utilisateur non root, réseau bloqué pour le rendu, cf. OWASP A10).
- `docker compose down -v`, `docker volume rm/prune`, `docker system prune` : jamais sans accord explicite du dev (perte de l'index ChromaDB).
