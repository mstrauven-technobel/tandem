---
paths:
  - "apps/api/**"
  - "apps/mcp-server/**"
  - "packages/**"
  - "tools/**"
---
# Architecture du back

Monolithe modulaire NestJS, hexagonal **là où un remplacement est prévu**, DDD léger. Pas de CQRS, pas de microservices. Détail : recap, section « Architecture ».

## Modules (contextes délimités)

`course-materials`, `competencies`, `learner-groups`, `trainers`, `teaching-assistant` (et `export` en V2, ADR-0006 révisé). Un module ne lit jamais les tables ni les classes internes d'un autre : il passe par le service exporté de ce module.

## Deux formes de module

- **Hexagonal** (`teaching-assistant`, `course-materials`) :
  ```
  <module>/
    domain/          entités, objets valeur, règles ; ne dépend de RIEN (ni NestJS, ni Prisma, ni SDK)
    application/     cas d'usage ; ports (interfaces) ; dépend du domaine ; utilise Prisma directement, sans port (ADR-0007)
    infrastructure/  adaptateurs qui implémentent les ports (Anthropic, ChromaDB, unpdf…)
    presentation/    contrôleurs REST, DTO, pipes Zod
    <module>.module.ts  câblage : port → adaptateur (injection par jeton)
  ```
  Sens des dépendances : `presentation → application → domain`, `infrastructure → application`. Jamais l'inverse.
  `application/` peut être rangé en sous-dossiers par fonctionnalité quand un module en mélange plusieurs (aujourd'hui `teaching-assistant` seulement : `generation/`, `teaching-method/`, `lesson-plan/`) ; les ports restent à la racine d'`application/` ([ADR-0015](../../docs/adr/0015-structure-du-back.md)).
- **Simple** (les autres modules) : `controller` + `service` + Prisma, sans couches. Ne pas ajouter de couches « pour la symétrie ».

## Ports

**Un port = un remplacement prévu dans la feuille de route.** Ports V1 : `LlmProvider`, `VectorStore`, `DocumentExtractor` (unpdf, ADR-0005), `IdentityProvider`, `CourseMaterialSearch` (client MCP de l'API, ADR-0002 révisé). Ports V2 : `GroupProfileSource` (import du questionnaire, ADR-0003 révisé) et `DocumentExporter` (Google Drive, OneDrive ou PPTX, ADR-0006 révisé) ; en V1, ni impression ni export (ADR-0006, révision du 2026-12-14). Ne pas en créer d'autre sans ADR.

- Un port parle **métier** : aucun type de bibliothèque (`Anthropic.*`, Chroma, Prisma) dans sa signature.
- Un seul adaptateur par port en V1. Chaque port a un faux (*fake*) pour les tests.
- Le port est déclaré comme interface + jeton d'injection (`export const LLM_PROVIDER = Symbol('LlmProvider')`).
- **Un port utilisé par plusieurs processus** (API, serveur MCP, indexeur) vit dans un package (`packages/vector-store` : interface, adaptateur et faux) ; chaque module NestJS qui l'utilise déclare son propre jeton d'injection.
- Même règle pour du code partagé qui n'est **pas** un port : des fonctions pures utilisées par plusieurs processus vivent dans un package, sans jeton d'injection (`packages/untrusted-content`, ADR-0005).

## Partage de code

- Schémas et types partagés : **uniquement** via `packages/schemas` (Zod, types inférés avec `z.infer`). Pas de duplication de type entre front, API et serveur MCP.
- Accès base : via `packages/db`.
- Configuration : `ConfigModule`, validée par un schéma Zod au démarrage.
