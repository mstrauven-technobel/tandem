---
paths:
  - "compose*.yaml"
  - "**/Dockerfile"
  - "**/.dockerignore"
  - "**/nginx.conf"
  - "docker/**"
---

# Docker (Tandem)

Skills de référence : `docker-project-foundations`, `docker-compose-patterns`, `docker-build-strategies`. Ces règles priment sur eux.

- Fichiers à la racine (pas `docker-compose.yml`) : `compose.yaml` pour le dev (ChromaDB seul) et `compose.demo.yaml` pour la démo, lançable par le jury avec Docker seul ([ADR-0018](../../docs/adr/0018-conteneurisation-demo-locale.md)).
- Dev : seul **ChromaDB** est conteneurisé (image à version figée, volume nommé, `healthcheck`, port publié sur `127.0.0.1` uniquement).
- Démo (ADR-0018) : tous les conteneurs partagent le réseau de `web` (`network_mode: "service:web"`), seul `web` publie un port, sur `127.0.0.1`. Aucune protection de l'API ni du serveur MCP n'est assouplie pour Docker. Volumes propres à la démo (`demo-*`), jamais ceux ni la base du dev. Images de base figées par *digest*, en `linux/amd64` et `linux/arm64` ; image Node en Debian (pas Alpine, à cause d'`onnxruntime-node`) ; processus sans root.
- SQLite est un fichier, pas un service : pas de conteneur de base de données.
- Secrets (`ANTHROPIC_API_KEY`…) : uniquement via `.env` (dev) ou `.env.demo` (démo, non versionné), jamais dans un fichier Compose, une image, un `ARG` ou un `ENV`. `SESSION_SECRET` et `MCP_SERVER_TOKEN` de la démo sont générés par le service `init` dans un volume, jamais fixés dans le dépôt (ADR-0018).
- Embeddings calculés localement : aucun service ne doit appeler une API externe d'embeddings.
- `docker compose down -v`, `docker volume rm/prune`, `docker system prune` : jamais sans accord explicite du dev (perte de l'index ChromaDB). Le projet `tandem-demo` compris, sauf pour la page du jury, qui documente `down -v` sur sa propre machine.
