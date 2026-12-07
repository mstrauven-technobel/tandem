# ADR-0007 — Persistance dans les modules hexagonaux : Prisma directement, sans port

- **Statut :** accepté
- **Date :** 2026-12-07

## Contexte

Deux modules de l'API sont hexagonaux : `course-materials` et `teaching-assistant` (`.claude/rules/architecture.md`). Leurs cas d'usage doivent lire et écrire dans SQLite. Le premier est l'import d'un document de référence (n° 9c, 3a), qui lit et écrit la table `reference_documents`.

Deux règles du projet tirent dans des sens opposés :

- **« Un port = un remplacement prévu dans la feuille de route »** (recap, section « Style d'architecture »). Or la persistance n'a aucun remplacement prévu : le passage de SQLite (V1) à PostgreSQL (V3) se fait **dans Prisma**, en changeant le fournisseur et l'adaptateur de base (recap, section « Choix techniques »).
- **`architecture.md` range Prisma dans `infrastructure/`**, parmi les adaptateurs. Cela suppose une interface côté `application`, donc un port.

Un précédent existe : `tools/indexer` reçoit un `PrismaClient` et ses tests tournent sur une **vraie base SQLite temporaire**, créée avec les migrations du projet (`applyMigrations` de `@tandem/db/testing`). Ils restent sans Docker, sans réseau et rapides.

Faits vérifiés le 07/12/2026 dans le dépôt :

- Prisma 7.10.1 (`prisma`, `@prisma/client`, `@prisma/adapter-better-sqlite3`), client créé par `createPrismaClient(url)` dans `packages/db`.
- `applyMigrations(file)` applique les migrations réelles, `CHECK` et triggers compris, avec `node:sqlite` (Node 24.21).

## Options

| Critère | **A. Prisma directement dans le cas d'usage** | B. Interface de dépôt (*repository*) + adaptateur Prisma + faux |
|---|---|---|
| Règle « un port = un remplacement prévu » | Respectée | Un port sans remplacement prévu |
| Tests du cas d'usage | Faux pour les vrais ports (`DocumentExtractor`, `VectorStore`), base SQLite temporaire réelle | Faux partout ; un test de plus pour l'adaptateur sur SQLite |
| Ce que les tests vérifient | Les vraies contraintes : empreinte unique, clés étrangères, `CHECK`, triggers | Le faux peut accepter ce que la base refuserait |
| Code | Le cas d'usage | Plus une interface, un adaptateur et un faux, par table ou par module |
| Passage à PostgreSQL (V3) | Prisma | Prisma aussi : le port n'apporte rien de plus |
| Cohérence avec l'existant | Comme `tools/indexer` | Deux façons d'accéder à la base dans le dépôt |
| Explication au jury | « Prisma est déjà l'abstraction de la base ; les ports isolent ce qui sera remplacé » | « Le métier ne connaît pas la base » |

## Décision

**Dans un module hexagonal, les cas d'usage de `application/` utilisent Prisma directement, reçu à la construction ; les ports restent réservés aux remplacements prévus, et les tests des cas d'usage tournent sur une base SQLite temporaire migrée.**

## Justification

1. **La règle des ports reste vraie.** Un port coûte une interface, un adaptateur et un faux. Il se justifie par un remplacement prévu. La persistance n'en a pas : PostgreSQL arrive en V3 par Prisma, pas par un nouvel adaptateur.
2. **Les tests vérifient la vraie base.** Une partie des règles de données vit dans SQLite : empreinte unique, clés étrangères, `CHECK`, triggers ([ADR-0006](0006-parcours-generation.md)). Un faux ne les reproduirait pas, ou les dupliquerait.
3. **Une seule façon de faire dans le dépôt.** L'indexeur fait déjà ainsi ; l'API, le serveur MCP et les outils lisent la base de la même manière.
4. **Le domaine reste pur.** Seule la couche `application` voit Prisma. Les règles métier (`domain/`) ne dépendent toujours de rien, et restent testées sans base.

## Conséquences

**Positives**

- Moins de code à écrire et à expliquer : pas de dépôt sans remplacement.
- Les tests attrapent les erreurs de contraintes que seule la base connaît.

**Négatives et risques**

- **La couche `application` dépend de Prisma** dans les modules hexagonaux. C'est un écart assumé à l'hexagonal « pur », à savoir défendre devant le jury avec la règle des ports.
- **Tests un peu plus lents** : une base temporaire par fichier de test (quelques dizaines de millisecondes, comme l'indexeur).
- Si un remplacement de la persistance apparaît un jour dans la feuille de route (autre chose que PostgreSQL par Prisma), il faudra un ADR et un port.

## Règles d'implémentation

- **Un cas d'usage reçoit `PrismaClient` à la construction**, comme ses ports. NestJS l'injectera au câblage ; d'ici là, les tests le passent eux-mêmes.
- **Le domaine ne voit jamais Prisma** : les règles métier restent des fonctions pures de `domain/`, appelées par le cas d'usage.
- **Pas de type Prisma dans un port** (règle inchangée) ni dans ce qu'un cas d'usage renvoie : il renvoie des types métier.
- **Tests** : une base SQLite temporaire par fichier de test, créée avec `applyMigrations` puis `createPrismaClient`, et supprimée à la fin. Faux pour les vrais ports. Pas de faux client Prisma.
- **Identifiants générés par le serveur** dans le cas d'usage (`randomUUID()`) quand un autre système en a besoin avant l'écriture (ChromaDB pour les morceaux d'un document). Sinon, la valeur par défaut du schéma.
- **Règle à corriger** : dans `.claude/rules/architecture.md`, l'exemple « Prisma » est retiré des adaptateurs de `infrastructure/`, avec un renvoi vers cet ADR.

## Liens

- `.claude/rules/architecture.md` : deux formes de module, règle des ports
- [ADR-0005 — Ingestion de documents PDF](0005-ingestion-documents-pdf.md) : table `reference_documents`, empreinte, réimport
- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : contraintes écrites dans les migrations
- `tools/indexer/src/index-course-material.test.ts` : le précédent (base SQLite temporaire)
