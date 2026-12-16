# Tandem

**Copilote pédagogique pour formateurs.**

Tandem propose aux formateurs des fiches méthode et des plans de cours adaptés à leur groupe et à leur propre profil, vérifiés par des règles métier, sans que les supports confidentiels ne quittent l'organisation.

> *AI copilot for trainers: suggests teaching methods and lesson plans tailored to the group and the trainer, grounded in course materials and checked by business rules.*

Projet personnel réalisé dans le cadre de la formation « Développer avec l'IA » (Technobel).
**Statut :** V1 en développement. Fiche méthode, plan de cours, profils, import de PDF et serveur MCP fonctionnent ; les exercices par niveau sont en cours de finition, le support de cours généré reste à faire ([découpage](docs/decoupage-v1.md)).

---

## Le problème

- Des groupes très hétérogènes : reconversions, jeunes diplômés, autodidactes.
- Des formateurs experts de leur matière, souvent externes, pas forcément pédagogues.
- Un public majoritairement passif.
- Des supports de cours confidentiels, qui ne peuvent pas être soumis à une IA grand public.

## La solution (V1)

- **Proposer une fiche méthode** adaptée à une notion et à un groupe (jeu de rôle, quiz, binômes…), avec des exercices par niveau en option, chacun avec un corrigé à vérifier par le formateur.
- **Générer un plan de cours** sur un ou plusieurs jours, qui respecte vraiment les contraintes de temps : durées, pauses, alternance théorie et pratique, fil conducteur, sources citées. Tout est vérifié par du code.
- **Signaler les prérequis manquants** du groupe avant la séance.
- **S'appuyer sur des documents de référence** : le formateur importe un PDF de documentation officielle, que les générations peuvent citer page par page.

L'outil tient compte du **groupe** (profil agrégé, facultatif) et du **formateur** (préférences, aisance avec chaque méthode, méthodes écartées). Le formateur garde toujours le dernier mot : il valide chaque génération.

## Fonctionnement

```mermaid
flowchart LR
    F[Formateur] --> D[Demande<br/>notion, groupe, paramètres]
    D --> C[Contexte<br/>profils, recherche dans les supports<br/>et le document de référence]
    C --> G[Génération JSON<br/>par le LLM]
    G --> V{Règles métier<br/>vérifiées par le code}
    V -- règle violée, 3 fois au plus --> G
    V --> A[Aperçu, puis validation<br/>par le formateur]
```

Un **workflow** plutôt qu'un agent : le chemin est connu d'avance, donc plus fiable, plus économe et testable. Le LLM propose, du code déterministe vérifie, le LLM corrige avec la liste des règles violées ; les erreurs restantes sont montrées au formateur ([boucle évaluateur-optimiseur](docs/notions/boucle-evaluateur-optimiseur.md)).

## Technologies et notions

| Notion | Dans Tandem |
|---|---|
| **LLM** | Claude, via l'API Anthropic (modèle et effort lus dans la configuration) : génération des fiches et des plans, et leurs corrections |
| **SDK** | SDK officiel Anthropic (`@anthropic-ai/sdk`) : sorties structurées, délai et relance bornés ; fournisseur remplaçable grâce au port `LlmProvider` |
| **RAG** | Générations fondées sur les extraits des supports et du document de référence, cités comme sources ; gain mesuré avec et sans RAG ([évaluation](docs/notions/evaluation-llm-avec-sans-rag.md)) |
| **Base vectorielle** | ChromaDB, avec des embeddings multilingues calculés localement (multilingual-e5-small) ([recherche sémantique](docs/notions/recherche-semantique.md)) |
| **MCP** | Serveur `course-materials` en lecture seule : les supports et le référentiel, utilisés par l'API (Streamable HTTP) et par Claude Desktop (stdio) ([MCP](docs/notions/mcp.md)) |
| **Sortie structurée** | Fiches et plans en JSON, validés par Zod puis par les règles métier |
| **Sécurité LLM** | Contenus importés traités comme des données (caractères invisibles retirés, formules suspectes signalées, extraits encadrés), texte du LLM toujours échappé, quota de générations, jeu d'évaluation hostile |

**Stack :** TypeScript 6.0 · Node 24 LTS · Angular 22 (Angular Material) · NestJS 12 · SDK Anthropic · SDK MCP v2 · ChromaDB · Transformers.js · SQLite (Prisma 7) · Zod 4 · Vitest · Docker Compose (ChromaDB en dev, toute l'application pour la démo)

## Architecture de la V1

```mermaid
flowchart LR
    UI[Front Angular] -- REST, cookie de session --> API[API NestJS<br/>workflows, règles métier,<br/>import de PDF]
    API -- MCP Streamable HTTP --> MCP[Serveur MCP<br/>course-materials]
    CD[Claude Desktop] -- MCP stdio --> MCP
    MCP --> CHROMA[(ChromaDB)]
    MCP -- lecture seule --> SQL[(SQLite)]
    API --> CHROMA
    API --> SQL
    API -- extraits uniquement --> LLM[API Anthropic<br/>Claude]
```

Monolithe modulaire NestJS, hexagonal là où un remplacement est prévu : le LLM, la base vectorielle, la lecture des PDF, l'identité et la recherche dans les supports sont derrière des ports, remplaçables sans toucher aux règles métier.

## Données et confidentialité

- **V1 : données fictives uniquement**, écrites à la main et validées par les schémas Zod (`data/`), plus des PDF de documentations officielles.
- Profils de groupe **agrégés** (secteur, tranche d'expérience, compétences, soft skills), par cases à cocher : aucun profil nominatif d'apprenant. Un profil est effacé 3 mois après la fin de la session.
- Embeddings calculés localement ; seuls les extraits nécessaires sont envoyés au LLM.
- Connexion simulée en V1 : le formateur choisit une identité fictive.
- Hors sélection et évaluation des personnes (AI Act : risque minimal). Détail : [fiche conformité](docs/fiche-conformite.md).

## Démarrer

**Pour essayer Tandem avec Docker seul** (sans Node) : [lancer la démo](docs/lancer-la-demo.md), en trois étapes.

Pour développer — prérequis : Node 24, Docker. Toutes les commandes passent par les scripts npm, depuis la racine.

```powershell
npm install
npm run models:download -w packages/embeddings
docker compose up -d
npm run migrate:dev -w packages/db
npm run seed -w packages/db
npm run index -w tools/indexer
```

Puis copier `apps/api/.env.example` vers `apps/api/.env` et `apps/mcp-server/.env.example` vers `apps/mcp-server/.env` (même `MCP_SERVER_TOKEN` des deux côtés, clé de l'API Anthropic), et lancer dans trois terminaux :

```powershell
npm run start:http -w apps/mcp-server
```

```powershell
npm run start -w apps/api
```

```powershell
npm run start -w apps/web
```

Le front répond sur `http://localhost:4200`. Les tests (`npm test`) ne touchent ni le réseau ni le LLM. Toutes les commandes : [CLAUDE.md](CLAUDE.md#commandes) ; Claude Desktop : [serveur MCP](apps/mcp-server/README.md).

## Feuille de route

| Version | Contenu |
|---|---|
| **V1** | Fiches méthode avec exercices par niveau, plans de cours paramétrables, support de cours généré à partir d'un PDF ; validation par règles métier et correction ; profils formateur et groupe, prérequis ; import de PDF de documentation officielle ; serveur MCP. Données fictives, API Anthropic |
| **V2** | Export (PPTX, Google Drive ou OneDrive), support de cours à partir d'une URL, import du questionnaire apprenant, ingestion de supports libres (PDF, PPTX, DOCX) normalisés, historique des plans, activités de groupe pour les coachs |
| **V3** | Données réelles : LLM sous contrat selon la confidentialité, PostgreSQL, SSO, cloisonnement par organisation |

## Documentation

| Document | Contenu |
|---|---|
| [Récapitulatif du projet](docs/recap-copilote-pedagogique.md) | Besoin métier, existant, présentation technique, données et RGPD, cas d'application, flux, architecture, règles, technologies, hypothèses, versions |
| [Décisions d'architecture (ADR)](docs/adr/README.md) | Chaque choix structurant, ses options écartées et ses révisions |
| [Notions](docs/notions/README.md) | Une notion technique expliquée par document |
| [Lancer la démo](docs/lancer-la-demo.md) | Tandem avec Docker seul, pour le jury : prérequis, commandes, dépannage |
| [Découpage de la V1](docs/decoupage-v1.md) | Les incréments et leur état |
| [Fiche conformité](docs/fiche-conformite.md) | Données personnelles, questions RGPD, services externes, niveau AI Act, rôles, questions au client |
| [Entretiens](docs/entretiens/synthese.md) | Synthèse des entretiens avec des formateurs et des coachs ; guides d'entretien (Word) dans le même dossier |
