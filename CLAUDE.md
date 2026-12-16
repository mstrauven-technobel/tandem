# Tandem

Copilote IA pour formateurs Technobel : à partir des supports de cours (RAG), du profil du groupe et des préférences du formateur, Tandem propose des fiches méthode et des plans de cours validés par des règles métier. Projet de formation « Développer avec l'IA », présenté à un jury.

Référence fonctionnelle et technique : [docs/recap-copilote-pedagogique.md](docs/recap-copilote-pedagogique.md). Décisions : [docs/adr/](docs/adr/README.md).

## Méthode de travail (1 dev + Claude)

- **Analyse → challenge → ADR.** Le dev pose son analyse, Claude la challenge (alternatives, risques, coût). Une fois d'accord, on écrit l'ADR. Toute décision structurante passe par un ADR ; si une tâche en implique une qui n'est pas tranchée, **s'arrêter et la proposer**, ne pas décider seul.
- **Un incrément à la fois.** Claude implémente un incrément petit et relisible, puis s'arrête : le dev relit avant le suivant. Ne jamais enchaîner deux incréments.
- **Une notion livrée = un document** dans `docs/notions/` (gabarit : `.claude/rules/docs.md`). Le proposer dès que la notion fonctionne.
- **Le dev doit pouvoir expliquer chaque ligne au jury.** Préférer le code simple et explicite à l'astuce ; justifier tout choix non évident.
- Skill `ponytail` actif par défaut (niveau `full`). Les ADR, les ports de la feuille de route et `docs/` ne sont jamais coupés.

## Git

- Jamais de travail sur `main` : une branche par sujet (`feat/…`, `fix/…`, `docs/…`, `chore/…`).
- **Claude ne commit et ne push que sur demande explicite.** Le dev ouvre et fusionne les PR.
- Messages au format Conventional Commits, en anglais : `feat(teaching-assistant): validate theory block duration`.

## Langue

- **Anglais** : code, identifiants, commentaires, JSDoc, README, noms de tests, messages de commit.
- **Français** : ADR (`docs/adr/`), documents de notion (`docs/notions/`), recap et documents destinés au jury.
- Identifiants selon le glossaire (`.claude/rules/glossary.md`) : un concept métier = un seul nom partout.
- Commentaires rares : ils expliquent le *pourquoi*, pas le *quoi*.

## Stack (V1)

TypeScript · Node 24 LTS · Angular 22 (Material) · NestJS 12 (ADR-0008) · SDK Anthropic (ADR-0001) · SDK MCP v2 (ADR-0002) · ChromaDB 1.x · embeddings locaux (Transformers.js, multilingual-e5-small) · SQLite + Prisma · Zod 4 · Docker Compose (ChromaDB en dev ; toute l'application pour la démo, ADR-0018).

Aucune nouvelle dépendance sans l'accord du dev (et un ADR si elle est structurante).

## Structure (monorepo npm workspaces)

```
apps/web            Front Angular
apps/api            API NestJS (monolithe modulaire)
apps/mcp-server     Serveur MCP course-materials (processus séparé, lecture seule)
packages/schemas    Schémas Zod du canevas, partagés par tous
packages/db         Schéma Prisma, migrations, client, amorçage (seed)
packages/embeddings Embeddings locaux (multilingual-e5-small, Transformers.js), hors ligne, et découpage des PDF importés (ADR-0005)
packages/vector-store Port VectorStore, adaptateur ChromaDB et faux (partagés par l'API, le serveur MCP et l'indexeur)
packages/untrusted-content Garde-fous du contenu non fiable : nettoyage, repérage, encadrement <document> (ADR-0005)
data                Données fictives écrites à la main (JSON validé par les schémas Zod)
models              Modèle d'embeddings téléchargé (non versionné)
tools/indexer       Pipeline d'indexation des supports et des fiches méthode (validation, tokens, découpage, embeddings, versions) ; ses chargeurs servent aussi aux scripts d'évaluation de l'API
docs/adr            Décisions d'architecture
docs/notions        Une notion technique expliquée par document
compose.yaml        ChromaDB (dev)
compose.demo.yaml   Toute l'application pour la démo, lançable par le jury avec Docker seul (ADR-0018)
Dockerfile          Image Node du monorepo (API, serveur MCP, initialisation de la démo)
docker              Script d'initialisation de la démo
```

## Commandes

Toujours passer par les scripts npm, jamais par un outil installé globalement.

| Commande | Effet |
|---|---|
| `npm install` | Installe toutes les dépendances du monorepo (racine) |
| `npm test` | Vitest dans tous les workspaces |
| `npm run test -w packages/schemas` | Vitest dans un seul workspace |
| `npm run typecheck` | `tsc --noEmit` dans tous les workspaces |
| `npm run lint` | ESLint (règles typées) sur tout le dépôt |
| `npm run format` / `npm run format:check` | Prettier : formate / vérifie (le Markdown est exclu) |
| `npm run generate -w packages/db` | Génère le client Prisma (`src/generated/`, non versionné ; lancé aussi avant `test` et `typecheck`) |
| `npm run migrate:dev -w packages/db -- --name <nom>` | Crée et applique une migration (`DATABASE_URL`, par défaut `file:./dev.db`) |
| `npm run migrate:reset -w packages/db` | Vide la base et réapplique les migrations : **lancé par le dev seulement** |
| `npm run migrate:deploy -w packages/db` | Applique les migrations sans en créer (`prisma migrate deploy`) : lancé par le service `init` de la démo (ADR-0018) |
| `npm run migrate:check -w packages/db` | Vérifie que les migrations correspondent à `schema.prisma` |
| `npm run studio -w packages/db` | Ouvre Prisma Studio sur la même base que les autres scripts |
| `docker compose up -d` | Démarre ChromaDB (127.0.0.1:8000, volume `chroma-data`). **Jamais `down -v`** sans accord du dev |
| `docker compose -f compose.demo.yaml --env-file .env.demo up --build` | Démo complète ([ADR-0018](docs/adr/0018-conteneurisation-demo-locale.md)) sur `http://localhost:8080` (`DEMO_PORT`) : le service `init` génère les secrets internes, télécharge le modèle, migre, amorce et indexe au premier lancement ; volumes `demo-*`, séparés du dev. **Jamais `down -v`** sans accord du dev |
| `npm run test:integration -w packages/vector-store` | Tests du vrai ChromaDB avec le vrai modèle (ChromaDB démarré et modèle téléchargé) ; hors de `npm test` |
| `npm run models:download -w packages/embeddings` | Télécharge une fois le modèle d'embeddings (commit figé) dans `models/`, en sautant les fichiers déjà là et vérifiés ; ensuite tout fonctionne hors ligne, tests compris |
| `npm run seed -w packages/db` | Valide les données de `data/` avec Zod puis les charge dans une base vide (refuse une base déjà remplie, sauf avec `-- --skip-if-seeded`, qui la laisse telle quelle) ; **sans les supports** |
| `npm run index -w tools/indexer` | Valide, enregistre (SQLite) et indexe (ChromaDB) les supports de `data/course-materials/`, puis indexe les fiches méthode de `data/teaching-methods.json` ; relançable sans risque (base amorcée, ChromaDB démarré, modèle téléchargé) |
| `npm run eval -w tools/indexer` | Pose les questions de `data/rag-evaluation.json` au vrai index et affiche le rang de chaque section attendue, puis hit@1/3/5 et MRR ; lecture seule, sans LLM (supports indexés, ChromaDB démarré, modèle téléchargé) |
| `npm run start -w apps/web` / `npm run build -w apps/web` | Front Angular : serveur de dev sur `http://localhost:4200` (l'API doit tourner sur le port 3000) / build de production dans `apps/web/dist/` |
| `npm run start -w apps/mcp-server` | Serveur MCP `course-materials` en stdio (lecture seule, [ADR-0013](docs/adr/0013-canal-principal-mcp-perimetre-ferme.md)) ; pour Claude Desktop, voir `apps/mcp-server/README.md` (supports indexés, ChromaDB démarré, modèle téléchargé) |
| `npm run start:http -w apps/mcp-server` | Le même serveur en Streamable HTTP, sur `127.0.0.1:3001/mcp` : l'API y lit les supports, à démarrer avec elle (même `MCP_SERVER_TOKEN` dans `apps/mcp-server/.env` et `apps/api/.env`, voir les `.env.example`) |
| `npm run eval:hostile -w apps/api` | Passe les cas de `data/hostile-evaluation.json` dans le workflow de la fiche méthode avec le **vrai LLM** (payant, 1 à 4 appels par cas) et affiche le résultat de chaque cas, les fuites du mot témoin et le score ; clé dans `apps/api/.env`, ni base ni ChromaDB |
| `npm run eval:rag-llm -w apps/api` | Pose les questions de `data/rag-evaluation.json` au **vrai LLM**, sans puis avec les sections trouvées par la recherche, et fait noter chaque réponse de 1 à 5 par un juge LLM face à la section attendue ; affiche les notes, les moyennes et l'écart avec / sans RAG (payant, 4 appels par question) ; clé dans `apps/api/.env`, supports indexés, ChromaDB démarré, modèle téléchargé |

**TypeScript est fixé sur `~6.0`** : typescript-eslint et Angular 22 n'acceptent pas encore TypeScript 7.

## Où trouver les règles détaillées

Les fichiers de `.claude/rules/` se chargent automatiquement selon les fichiers touchés :

| Fichier | S'applique à |
|---|---|
| `architecture.md` | `apps/api`, `apps/mcp-server`, `packages` : modules, hexagonale, ports |
| `domain.md` | dossiers `domain/` : règles métier pures |
| `llm.md` | prompts, workflows, agent : ADR-0001 + OWASP LLM |
| `security.md` | API et serveur MCP : OWASP web, préservation des données |
| `mcp-server.md` | `apps/mcp-server` : ADR-0002 |
| `database.md` | `packages/db` : Prisma, SQLite |
| `testing.md` | fichiers de test |
| `glossary.md` | tout le code |
| `angular.md`, `docker.md` | front, conteneurs |
| `docs.md` | `docs/` : ADR et documents de notion |

Commandes de la méthode (lancées par le dev) : `/adr <sujet>` (challenge puis ADR), `/increment <objectif>` (un incrément puis relecture), `/notion-doc <notion>` (document pour le jury). Claude les **propose** au bon moment mais ne les lance pas lui-même.

Agents de relecture (`.claude/agents/`, lecture seule, regard indépendant) : `code-reviewer` (architecture, ADR, tests), `security-auditor` (OWASP web et LLM, données personnelles), `jury-examiner` (questions de soutenance). Les lancer à la demande du dev, ou les proposer en fin d'incrément.

Skills du projet : `angular-developer`, `mcp-builder`, `docker-*`, `ponytail`. Chacun a une section « Tandem » qui prime sur le texte d'origine.
