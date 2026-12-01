# Découpage de la V1 en incréments

- **Date :** 2026-12-01
- **Statut :** accepté ; à mettre à jour au fil des incréments (colonne « État »).
- **Sources :** [récapitulatif](recap-copilote-pedagogique.md) (cas d'application CA1 à CA14), [ADR](adr/README.md).

## Principes

1. **Le domaine d'abord.** Les règles du plan de cours sont pures, testables entièrement, sans réseau ni coût.
2. **Les risques techniques tôt.** Embeddings locaux sous Windows, ChromaDB, compatibilité du SDK MCP v2 avec Claude Desktop ([ADR-0002](adr/0002-version-sdk-mcp.md)).
3. **Une première démo de bout en bout dès le lot 3**, pour ne pas découvrir l'intégration à la fin.
4. **Un incrément = environ 15 minutes de relecture.** Implémenté avec `/increment`, relu par le dev avant le suivant.

## Vue d'ensemble

```mermaid
flowchart LR
    L0[Lot 0<br/>Fondations] --> L1[Lot 1<br/>Canevas et données]
    L1 --> L2[Lot 2<br/>RAG]
    L2 --> L3[Lot 3<br/>Premier workflow]
    L3 --> L4[Lot 4<br/>Plan de cours]
    L4 --> L5[Lot 5<br/>MCP et supports]
    L5 --> L6[Lot 6<br/>P2 et soutenance]
```

Les lots 0 à 4 forment le **minimum présentable**. Le lot 6 est la variable d'ajustement.

## Lot 0 — Fondations

| # | Incrément | Cas | Critère de fin | État |
|---|---|---|---|---|
| 1 | Monorepo npm workspaces, TypeScript strict, Vitest ; section « Commandes » de `CLAUDE.md` | — | `npm test` passe à la racine | Fait |
| 2 | Domaine `LessonPlan` : les 7 règles de validation, dont le fil conducteur | CA2 | Un test par règle, tous verts | Fait |

## Lot 1 — Canevas et données

| # | Incrément | Cas | Critère de fin | État |
|---|---|---|---|---|
| 3 | Schémas Zod du support et de la fiche méthode (`packages/schemas`) | CA6 | Un support d'exemple est validé, un support invalide est rejeté | Fait |
| 4a | Schéma Zod de la sortie du plan et des paramètres ; le domaine `LessonPlan` importe ses types de `@tandem/schemas` | CA2 | Les tests du domaine passent sans modification | À relire |
| 4b | Schémas Zod : profil de groupe, persona, profil formateur | CA4, CA13 | Seuil des minorités et valeurs fermées testés | À faire |
| 5 | Prisma + SQLite : référentiel, formateurs, groupes, versions de supports, plans ; migration et amorçage | CA12 | La migration s'applique, l'amorçage charge les données | À faire |
| 6 | Jeu de données minimal **écrit à la main** : 2 supports, 5 fiches méthode, 3 personas, 2 formateurs | — | Toutes les données passent la validation Zod | À faire |

## Lot 2 — RAG

| # | Incrément | Cas | Critère de fin | État |
|---|---|---|---|---|
| 7 | Embeddings locaux (Transformers.js, multilingual-e5-small) sous Windows et Node 24 | — | Test de dimension et de similarité | À faire |
| 8 | `compose.yaml` ChromaDB, port `VectorStore`, adaptateur et faux | — | Recherche réussie sur un index de test | À faire |
| 9 | Indexation : validation, découpage, embeddings, versions ; réindexation | CA6, CA7 | Après modification, seule la version courante est trouvée | À faire |
| 10 | Jeu d'évaluation du RAG (environ 15 questions) et mesure du rappel | — | Score affiché ; proposer `/notion-doc` RAG | À faire |

## Lot 3 — Premier workflow et première démo

| # | Incrément | Cas | Critère de fin | État |
|---|---|---|---|---|
| 11 | Squelette de l'API NestJS, `ConfigModule` validé par Zod, modules `trainers` et `learner-groups` | CA12, CA4 | Routes testées ; profil de groupe versionné | À faire |
| 12 | Port `LlmProvider`, adaptateur Anthropic et faux ; sortie structurée | — | Test avec le faux ; un appel réel lancé à la main | À faire |
| 13 | Workflow méthodologie, avec aisance du formateur et écarts de prérequis | CA1, CA8, CA14 | Une fiche JSON valide, avec ses sources | À faire |
| 14 | Front minimal : sélection du formateur, demande de méthode, aperçu | CA1, CA12 | **Première démo de bout en bout** | À faire |

## Lot 4 — Plan de cours

| # | Incrément | Cas | Critère de fin | État |
|---|---|---|---|---|
| 15 | Workflow plan de cours : génération, validation, correction (3 fois au maximum), fil conducteur | CA2, CA3 | Un plan invalide est corrigé ; les erreurs restantes sont affichées | À faire |
| 16 | Écran « profil de groupe » : persona, saisie à cocher, version | CA4 | Profil enregistré, version incrémentée | À faire |
| 17 | Écrans « préférences » et « demande de plan », avec aperçu | CA3, CA13 | Plan affiché avec les paramètres appliqués | À faire |
| 18 | Export PDF (Puppeteer) | CA5 | Le PDF est identique à l'aperçu | À faire |

## Lot 5 — MCP et supports

| # | Incrément | Cas | Critère de fin | État |
|---|---|---|---|---|
| 19 | Serveur MCP en stdio, testé dans Claude Desktop (périmètre fixé par l'ADR du canal principal) | CA10 | Une question posée dans Claude Desktop reçoit une réponse sourcée | À faire |
| 20 | Streamable HTTP et client MCP dans l'API (remplace l'accès direct aux supports) | CA1 | Le workflow passe par MCP | À faire |
| 21 | Écran de gestion des supports (import d'un JSON au format du canevas) | CA6, CA7 | Un nouveau support est utilisé par le workflow | À faire |

## Lot 6 — P2 et soutenance

| # | Incrément | Cas | État |
|---|---|---|---|
| 22 | Signalement des versions de support et de profil sur un plan | CA9 | À faire |
| — | Selon le temps : agent question libre (CA11), bonus (CA15 à CA17, CA26, CA27), générateur de données par LLM | — | — |
| — | Documents de notion manquants, agents `security-auditor` et `jury-examiner` | — | — |

## Choix assumés

| Choix | Pourquoi | Inconvénient accepté |
|---|---|---|
| Données écrites à la main (n° 6), générateur LLM en fin de projet | Le générateur est un outil, pas une fonctionnalité. Il coûte du temps et de l'argent avant d'avoir un RAG qui fonctionne | Le jeu de données livré risque de rester petit |
| Front dès le lot 3 (n° 14) | Une tranche fine de bout en bout réduit le risque d'intégration | Interrompt le travail sur le back |
| MCP en lot 5 | Le workflow lit d'abord ChromaDB directement, puis passe par MCP (n° 20) | Le test Claude Desktop demandé par l'ADR-0002 arrive tard ; le n° 19 peut être avancé juste après le lot 2 |
| 22 incréments sur un projet de 2 semaines | Lots 0 à 4 = minimum présentable | Rythme tendu, relecture comprise |

## Prérequis à trancher

| Avant | Quoi | Forme |
|---|---|---|
| n° 1 | Vitest pour le back ; outil de lint (ESLint et Prettier = nouvelles dépendances) | Accord du dev, noté dans l'incrément |
| n° 3 | Sections du canevas d'un support | **Tranché** : [ADR-0004](adr/0004-canevas-et-decoupage-rag.md) |
| n° 4 | Schéma Zod de la sortie du plan et types du domaine `LessonPlan` : **tranché**, le domaine importe ses types de `@tandem/schemas` | Accord du dev |
| n° 11 | `@tandem/schemas` exporte ses sources TypeScript (`./src/index.ts`) : à revoir quand l'API sera compilée pour la production (compiler le package, ou exécuter l'API depuis les sources). Node seul échouera : `index.ts` importe `./common.js`, qui n'existe qu'en `.ts` | Accord du dev |
| n° 11 | API en ESM ou en CommonJS : `verbatimModuleSyntax` (base TypeScript) refuse `import`/`export` dans un paquet CommonJS, format généré par le CLI NestJS | ADR via `/adr` |
| n° 11 | Tests NestJS sous Vitest : plugin SWC (`unplugin-swc`) pour les métadonnées de décorateurs, et `experimentalDecorators` / `emitDecoratorMetadata` dans le tsconfig de l'API | Nouvelle dépendance : accord du dev |
| n° 11 et 14 | Nom des fichiers de test : les CLI Nest et Angular génèrent des `*.spec.ts`, la règle impose `*.test.ts` | Accord du dev, puis mise à jour de `.claude/rules/testing.md` |
| n° 14 | Le front surcharge `moduleResolution: "bundler"` (la base est en `NodeNext`) | Noté dans l'incrément |
| n° 12 | Les unions discriminées Zod deviennent `oneOf` en JSON Schema : vérifier que les sorties structurées d'Anthropic l'acceptent, sinon passer à `z.union` (les objets stricts gardent les blocs exclusifs) | Vérifié dans l'incrément |
| n° 12 | Clé API Anthropic et plafond de dépense | Configuration (`.env`), [ADR-0001](adr/0001-choix-sdk-llm.md) |
| n° 19 | Canal principal : hybride actuel (A) ou étendu (B) | ADR via `/adr` |
