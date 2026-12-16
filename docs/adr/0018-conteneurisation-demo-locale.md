# ADR-0018 — Démo conteneurisée : Tandem lancé par Docker seul, sur un réseau partagé derrière nginx

- **Statut :** accepté
- **Date :** 2026-12-16
- **Révision :** 2026-12-16, après l'essai du réseau partagé (incrément n° 1) : port par défaut de la démo 8080 au lieu de 4200 (voir [Révision du 2026-12-16](#révision-du-2026-12-16))
- **Écarts à l'implémentation :** 2026-12-16, après la relecture des incréments n° 1 à 6 (voir [Écarts à l'implémentation](#écarts-à-limplémentation-2026-12-16))

## Contexte

Pour la soutenance, toute la V1 doit se lancer par Docker : front, API, serveur MCP et ChromaDB. Deux cas :

- **la démo devant le jury**, sur le portable du dev ;
- **chaque membre du jury chez lui**, sur son propre ordinateur, à partir du dépôt GitHub (public). Il n'a que Docker : ni Node, ni `npm install`, ni le modèle d'embeddings, ni les `.env` du dev, ni la connaissance de l'ordre des scripts.

Dans les deux cas, Tandem tourne **en local** et n'est joignable que depuis la machine qui le lance. Aucun déploiement sur un serveur n'est prévu en V1.

Aujourd'hui, seul ChromaDB est conteneurisé (`compose.yaml`, `.claude/rules/docker.md`). Le reste se lance par des scripts npm, dans un ordre que seul le dev connaît : télécharger le modèle, migrer, amorcer, indexer, puis lancer le serveur MCP, l'API et le front.

Le code suppose partout que les services se parlent sur `127.0.0.1`. Relevé dans le dépôt le 16/12/2026 :

| Endroit | Ce qu'il fait | Décidé par |
|---|---|---|
| `apps/api/src/main.ts` | L'API écoute sur `127.0.0.1` | ADR-0009 |
| `apps/mcp-server/src/main-http.ts` | Le serveur MCP écoute sur `127.0.0.1` | ADR-0002 |
| `apps/api/src/config/app-config.ts` | `MCP_SERVER_URL` refusée si l'hôte n'est pas `127.0.0.1` (le jeton voyage avec chaque requête) | ADR-0002 |
| `apps/mcp-server/src/http-server.ts` | `localhostHostValidation` : 403 si l'en-tête `Host` n'est pas local | ADR-0002 |
| `apps/api/src/identity/host.guard.ts` | 403 si l'en-tête `Host` n'est pas `localhost`, `127.0.0.1` ou `[::1]` | ADR-0009 |
| `packages/vector-store/src/chroma-vector-store.ts` | `CHROMA_HOST = '127.0.0.1'`, port 8000 | — |
| `apps/web/src/app/api-url.ts` | Le front appelle `http://localhost:3000` | — |

Dans un Compose classique, chaque conteneur a sa propre adresse et les services s'appellent par leur nom (`mcp-server`, `chromadb`). Les six premiers endroits casseraient, dont trois protections décidées par des ADR.

Autres contraintes relevées dans le dépôt :

- les générations sont des requêtes synchrones (`POST /teaching-methods`, `POST /lesson-plans`) : jusqu'à 4 appels au LLM, chacun limité à 2 × `LLM_CALL_TIMEOUT_MS` (5 min), soit 40 minutes au pire ;
- un PDF importé peut peser jusqu'à `REFERENCE_DOCUMENT_MAX_BYTES` (20 Mo) ;
- l'amorçage refuse une base déjà remplie (`packages/db/src/seed/seed-database.ts`) ; l'indexation, elle, se relance sans risque ;
- `models:download` télécharge toujours les fichiers du modèle (130 Mo), même s'ils sont déjà là, et vérifie leur SHA-256 ;
- `SESSION_SECRET` (ADR-0009) et `MCP_SERVER_TOKEN` (ADR-0002) sont obligatoires, 32 caractères au moins ;
- `.gitignore` ignore `.env`, mais pas un fichier `.env.demo`.

Faits vérifiés à la source le 16/12/2026 :

- [Image officielle `node`](https://hub.docker.com/_/node) : dernière version 24 LTS `24.24.0`, tag `24.24.0-bookworm-slim` (Debian 12, la base de `24-slim`). Plateformes : `linux/amd64` et `linux/arm64/v8` (`docker buildx imagetools inspect`).
- [Image `nginxinc/nginx-unprivileged`](https://hub.docker.com/r/nginxinc/nginx-unprivileged), l'image nginx officielle sans root citée par la page de [`nginx`](https://hub.docker.com/_/nginx) : tag `1.30-alpine` (branche stable 1.30), en `linux/amd64` et `linux/arm64`. Le tag `1.30.9-alpine` n'existe pas pour cette image.
- `chromadb/chroma:1.5.9`, l'image déjà figée dans `compose.yaml` : `linux/amd64` et `linux/arm64`. Un Mac Apple Silicon peut donc tout lancer sans émulation.
- [`onnxruntime-node`](https://github.com/microsoft/onnxruntime/blob/main/js/node/README.md) (moteur de Transformers.js) livre des binaires précompilés pour Linux x64 et arm64 ; Alpine (musl) n'est pas dans la liste. Dans `node_modules`, `bin/napi-v6/linux/` ne contient que `x64` et `arm64`, sans variante musl. L'image Node doit donc être une Debian, pas une Alpine.
- [Spécification Compose](https://docs.docker.com/reference/compose-file/container-spec/) : `network_mode: "service:<nom>"` donne au conteneur le réseau d'un autre service ; il est alors interdit de déclarer `networks`. La documentation ne dit pas où se déclarent les ports publiés dans ce cas : à vérifier par un essai (premier incrément).
- Les `node_modules` installés sous Windows ne servent pas dans un conteneur Linux (binaires natifs de `better-sqlite3`, `onnxruntime-node`, Prisma) : l'image fait son propre `npm ci`.

## Options

### Réseau entre les conteneurs

| Critère | A. Un service par conteneur, appels par nom de service | **B. Les conteneurs partagent le réseau de nginx** | C. ChromaDB seul, script de lancement |
|---|---|---|---|
| Principe | Chaque conteneur a son adresse ; l'API appelle `mcp-server`, `chromadb` | Tous les conteneurs partagent l'interface réseau du conteneur `web` (`network_mode: "service:web"`) : ils se voient sur `127.0.0.1`, comme sur la machine du dev. Seul nginx publie un port | Un script npm lance l'API, le serveur MCP et le front ; ChromaDB reste dans `compose.yaml` |
| Code de l'application modifié | Les six endroits du tableau, plus le front | Le front seulement (`/api` au lieu de `http://localhost:3000`) | Aucun |
| Protections des ADR-0002 et 0009 | Trois sont élargies (écoute, `MCP_SERVER_URL`, `Host` du serveur MCP) et chacune doit se justifier | Aucune n'est modifiée | Aucune n'est modifiée |
| Lancement chez le jury, avec Docker seul | Oui | Oui | Non : demande Node et l'ordre des scripts |
| Isolation entre conteneurs | Réelle | Aucune entre eux, comme aujourd'hui sur la machine | — |
| Forme | Habituelle dans Compose | Moins courante (le principe du *sidecar*, ou d'un pod Kubernetes) ; à essayer d'abord | — |
| Utile pour un déploiement sur un serveur (V3) | Oui : des hôtes configurables | Non : il faudra repasser par A | Non |
| Coût | 9 à 10 incréments | 6 incréments | 0 à 1 |

### Distribution au jury

| Critère | **a. `git clone`, puis construction locale (`up --build`)** | b. Images toutes faites sur un registre (GHCR) |
|---|---|---|
| Ce que le jury fait | Clone le dépôt public, remplit un fichier, lance une commande | Télécharge un `compose` et les images |
| Premier lancement | Plus long : construction des images, téléchargement du modèle, indexation | Plus court : pas de construction |
| Travail en plus | Aucun | CI qui construit pour amd64 et arm64 et publie à chaque version |
| Publication | Aucune | Images publiques sur un registre |

### Secrets internes (`SESSION_SECRET`, `MCP_SERVER_TOKEN`)

| Critère | **Générés au premier lancement, dans un volume** | Le jury les génère lui-même | Valeurs fixes dans le dépôt |
|---|---|---|---|
| Ce que le jury fait | Rien | Lance deux commandes de génération et recopie les valeurs | Rien |
| Sécurité | Un secret propre à chaque installation | Idem, si le jury le fait bien | Secret connu de tous (dépôt public) : à refuser |
| Code | Quelques lignes dans le script d'initialisation | Aucun | Aucun |

## Décision

**La démo se lance par Docker seul : `compose.demo.yaml` démarre tout Tandem dans des conteneurs qui partagent le réseau du conteneur nginx, seul nginx publie un port sur `127.0.0.1`, un service d'initialisation prépare tout au premier lancement (modèle, base, index, secrets internes), et le jury construit les images à partir du dépôt cloné en ne fournissant que sa propre clé Anthropic ; aucune protection de l'API ni du serveur MCP n'est modifiée.**

```mermaid
flowchart LR
    B[Navigateur] -->|127.0.0.1:8080| W
    subgraph NET [Réseau partagé du conteneur web : 127.0.0.1]
        W[web : nginx<br/>front + /api] -->|127.0.0.1:3000| A[api]
        A -->|127.0.0.1:3001, jeton| M[mcp-server]
        A -->|127.0.0.1:8000| C[chromadb]
        M -->|127.0.0.1:8000| C
        I[init : une fois] -.->|127.0.0.1:8000| C
    end
    I -.-> V[(volumes demo-db, demo-models, demo-secrets)]
    A --- V
    M --- V
    C --- CV[(volume demo-chroma)]
    A -->|HTTPS, clé du jury| L[API Anthropic]
```

## Justification

1. **Aucune protection n'est assouplie.** Dans le réseau partagé, l'API joint le serveur MCP sur `127.0.0.1:3001` et ChromaDB sur `127.0.0.1:8000`, comme aujourd'hui. nginx transmet le nom d'hôte demandé par le navigateur (`localhost`) et son `Origin` : la garde d'hôte, la garde d'origine (ADR-0009) et les gardes du serveur MCP (ADR-0002) restent telles quelles.
2. **Le code de l'application ne change presque pas.** Seul le front passe à une adresse relative (`/api`). Le front et l'API ont alors la même origine, en démo comme en dev (grâce au proxy de `ng serve`).
3. **L'isolation de A n'apporte rien ici.** Tout tourne sur une seule machine, derrière `127.0.0.1`. Son coût (trois protections à rouvrir, sept endroits du code) servirait un déploiement sur un serveur que la V1 n'a pas.
4. **Le jury n'a rien à savoir de Tandem.** Il remplit sa clé et lance une commande. L'ordre des scripts (modèle, migrations, amorçage, indexation) et la génération des secrets sont dans le service `init`, qui se relance sans risque.
5. **Chacun sa clé Anthropic.** La clé du dev ne quitte jamais sa machine. Chaque membre du jury paie ses propres appels et fixe son propre plafond dans la console Anthropic.
6. **Construction locale plutôt qu'un registre.** Le dépôt est déjà public. Construire chez soi ne demande ni CI ni publication ; le prix est un premier lancement plus long, annoncé dans la page du jury.
7. **Secrets générés plutôt que fixés.** Un secret écrit dans un dépôt public n'en est plus un. Le générer au premier lancement donne un secret propre à chaque installation, sans rien demander au jury.
8. **Le dev garde son environnement.** `compose.yaml` (ChromaDB sur `127.0.0.1:8000`) et les scripts npm ne changent pas. La démo a son propre projet Compose, ses volumes et ses fichiers d'environnement. Les deux peuvent tourner en même temps.
9. **Facile à expliquer au jury.** « Les conteneurs reproduisent ma machine : ils se parlent sur 127.0.0.1, et nginx est la seule porte d'entrée, sur 127.0.0.1 aussi. »

## Conséquences

**Positives**

- Trois étapes chez le jury : cloner, copier `.env.demo.example` en `.env.demo` et y mettre sa clé, puis lancer `docker compose`.
- Fonctionne sous Windows (Docker Desktop avec WSL2), macOS (Intel et Apple Silicon) et Linux.
- La démo du dev et celle du jury sont identiques : même fichier, même commande.
- Le front utilise une adresse relative : CORS ne sert plus en pratique (il reste configuré, sans effet).

**Négatives et risques**

- **Premier lancement long** chez le jury : construction des images (`npm ci` du monorepo, build Angular), téléchargement du modèle (130 Mo), indexation sur le processeur. À chiffrer lors de l'essai et à annoncer dans la page du jury.
- **Le premier lancement a besoin d'Internet** : images Docker, paquets npm, modèle (Hugging Face), puis l'API Anthropic à chaque génération.
- **Pas d'isolation entre les conteneurs** de la démo : un conteneur compromis atteint les autres sur `127.0.0.1`. Le risque est le même qu'aujourd'hui sur la machine du dev ; tout reste fermé à l'extérieur.
- **Tout dépend du conteneur `web`** : s'il redémarre, les autres perdent leur réseau et doivent redémarrer aussi.
- **Forme peu courante**, et un point non documenté (où se publient les ports) : le premier incrément est un essai. S'il échoue, l'option A revient, avec une révision de cet ADR.
- **Image Node de 3,4 Go** (mesurée le 16/12/2026, incrément n° 3 ; l'estimation de départ était d'environ 1 Go) : l'API et le serveur MCP sont lancés par `tsx`, sans compilation (ADR-0008), donc l'image contient tout le monorepo, dépendances de dev comprises. Le `npm ci` complet installe aussi Angular et les outils de dev, et `onnxruntime-node` apporte ses binaires pour plusieurs plateformes. Une installation limitée aux workspaces utiles la réduirait, au prix d'un Dockerfile plus long à expliquer : écarté tant que la taille ne gêne pas le jury.
- **Coût des appels au LLM** à la charge de chaque membre du jury. La page du jury le dit, avec le conseil de fixer un plafond de dépense.
- **Rien n'est réutilisable pour un déploiement sur un serveur** (V3) : il faudra des hôtes configurables (option A), ce que l'ADR-0009 prévoyait déjà, et une vraie identité.
- **Claude Desktop** : sur le portable du dev, il reste en mode dev (serveur MCP en stdio sur la machine, ChromaDB de `compose.yaml`, base de dev, contenu identique puisque tout vient de `data/`). Chez le jury, il demande le service facultatif `mcp-stdio` ; sans lui, le jury ne peut pas brancher Claude Desktop.
- **Les scripts d'évaluation** (`eval`, `eval:hostile`, `eval:rag-llm`) restent hors de Docker : ce sont des outils de dev.

## Règles d'implémentation

**Fichiers**

- **`compose.demo.yaml`** à la racine, avec `name: tandem-demo` ; `compose.yaml` ne change pas.
- **`Dockerfile`** à la racine : l'image Node du monorepo (`api`, `mcp-server`, `init`).
- **`apps/web/Dockerfile`** et **`apps/web/nginx.conf`** : l'image du front.
- **`docker/demo-init.sh`** : le script du service `init` (POSIX `sh`).
- **`.dockerignore`** à la racine : au moins `node_modules/`, `**/.env`, `.env.demo`, `*.db*`, `models/`, `dist/`, `.angular/`, `.git/`, `coverage/`, `packages/db/src/generated/`.
- **`.env.demo.example`** versionné (`ANTHROPIC_API_KEY=`, `LLM_MODEL=`, `DEMO_PORT=8080`, avec un commentaire par variable) ; **`.env.demo`** ajouté à `.gitignore`.
- **Fins de ligne `LF`** pour `*.sh`, `Dockerfile` et `*.conf`, pour qu'un clone sous Windows ne casse pas le script ni la configuration lus dans Linux. Déjà assuré par le `.gitattributes` existant (`* text=auto eol=lf`) : rien à ajouter (voir les écarts).

**Commande de lancement** (la même pour le dev et le jury)

```
docker compose -f compose.demo.yaml --env-file .env.demo up --build
```

**Services**

- `web` : possède le réseau partagé ; seul port publié : `127.0.0.1:${DEMO_PORT:-8080}:8080`.
- `chromadb` : la même image que `compose.yaml`, figée par son *digest*, avec le même `healthcheck` ; `network_mode: "service:web"`.
- `init` : `network_mode: "service:web"`, lancé à chaque `up`, s'arrête une fois fini ; attend que `chromadb` soit sain.
- `api` et `mcp-server` : `network_mode: "service:web"` ; attendent `init` (`condition: service_completed_successfully`).
- Aucun service ne publie de port, sauf `web`. Aucun ne déclare `networks`.

**Volumes nommés**, propres à la démo (jamais ceux ni la base du dev)

| Volume | Monté dans | Accès |
|---|---|---|
| `demo-db` (`/data`) | `init`, `api`, `mcp-server` | Lecture-écriture (le serveur MCP ouvre la base en lecture seule lui-même) |
| `demo-models` (`/app/models`) | `init` en écriture ; `api`, `mcp-server` | Lecture seule hors `init` |
| `demo-secrets` (`/secrets`) | `init` en écriture ; `api`, `mcp-server` | Lecture seule hors `init` |
| `demo-chroma` (`/data` de ChromaDB) | `chromadb` | — |

**Le service `init`**, idempotent : chaque étape se saute si elle est déjà faite, et un deuxième `up` ne change rien.

1. **Secrets internes** : si `/secrets/demo.env` n'existe pas, il y écrit `SESSION_SECRET` et `MCP_SERVER_TOKEN`, chacun de 32 octets aléatoires (`openssl rand -hex 32`, voir les écarts), avec des droits `0600`. Chaque secret passe d'abord par une variable, puis le fichier est écrit sous un nom temporaire et renommé : un échec ou une interruption ne laisse jamais un fichier vide ou partiel que le lancement suivant garderait.
2. **Modèle** : si les fichiers de `MODEL_FILES` ne sont pas tous dans `/app/models`, lance `npm run models:download -w packages/embeddings` (qui vérifie le SHA-256).
3. **Migrations** : `npm run migrate:deploy -w packages/db`, un nouveau script (`prisma migrate deploy`) qui applique les migrations sans en créer.
4. **Amorçage** : seulement si la base est vide. `seed` reçoit une option `--skip-if-seeded` : base déjà remplie → message et sortie sans erreur ; sans l'option, le refus actuel ne change pas.
5. **Indexation** : `npm run index -w tools/indexer` (déjà relançable).

Toute erreur arrête `init` avec un code non nul : `api` et `mcp-server` ne démarrent pas, et le message reste dans `docker compose logs init`.

**Configuration des services**

- `DATABASE_URL=file:/data/tandem.db` est donnée par `environment:` (ce n'est pas un secret).
- `WEB_ORIGIN=http://localhost:${DEMO_PORT:-8080}` est donnée par `environment:` : elle suit toujours le port publié.
- `api` reçoit `env_file: .env.demo` (clé et modèle du jury). Ni `api` ni `mcp-server` ne lisent les `.env` des dossiers `apps/` : ils ne sont pas dans l'image (`.dockerignore`).
- `api` et `mcp-server` chargent `/secrets/demo.env` dans leur environnement juste avant de démarrer (`set -a; . /secrets/demo.env; exec npm run …`). Les secrets ne sont jamais dans `compose.demo.yaml`, une image, un `ENV` ni un `ARG`.

**Images**

- **Image Node** : base `node:24.24.0-bookworm-slim` figée par *digest* (Debian, à cause d'`onnxruntime-node`), `npm ci`, puis `npm run generate -w packages/db`. Chaque service choisit sa commande. Les processus tournent sous l'utilisateur `node`, pas root.
- **Image du front**, en plusieurs étapes : `npm run build -w apps/web` dans l'image Node, puis seulement `apps/web/dist/` copié dans `nginxinc/nginx-unprivileged:1.30-alpine`, figée par *digest*.
- Toutes les images de base existent en `linux/amd64` et `linux/arm64` : aucune `platform:` forcée dans `compose.demo.yaml`.

**nginx**

- Écoute sur le port 8080 (celui de l'image `nginx-unprivileged`). Sert le front, avec un retour à `index.html` pour les routes d'Angular.
- `location /api/` transmet à `http://127.0.0.1:3000/` (le préfixe `/api` est retiré), avec `proxy_set_header Host $host` : l'API reçoit le nom demandé par le navigateur, sans le port. `localhost` passe la garde d'hôte, un nom étranger (DNS rebinding) non. Jamais de `Host localhost` écrit en dur : il désactiverait cette garde.
- `client_max_body_size` au moins égal à `REFERENCE_DOCUMENT_MAX_BYTES` (20 Mo) : sans ça, nginx refuse les PDF au-delà de 1 Mo (sa valeur par défaut).
- `proxy_read_timeout` au moins égal à la durée maximale d'une génération (4 appels × 2 × `LLM_CALL_TIMEOUT_MS`, soit 40 minutes) : nginx ne coupe jamais une requête avant l'API. Un commentaire nomme ces constantes.

**Front**

- `API_URL` vaut `/api` (adresse relative) ; les tests du front suivent.
- `ng serve` utilise un `proxy.conf.json` : `/api` est transmis à `http://127.0.0.1:3000` (voir les écarts), préfixe retiré, sans changer l'en-tête `Host` (`changeOrigin: false`).

**Documentation**

- **`docs/lancer-la-demo.md`**, en français, pour le jury : prérequis (Docker Desktop, WSL2 sous Windows, environ 10 Go de disque libre : images, cache de construction et volumes, Internet au premier lancement), les trois étapes, la durée du premier lancement, le coût des appels au LLM et le conseil d'un plafond de dépense, l'arrêt (`down`) et la suppression complète (`down -v`, qui efface la base et l'index **de la démo** seulement).
- Le `README.md` (en anglais) renvoie vers cette page.

**Ordre des incréments**

1. Essai du réseau partagé : `compose.demo.yaml` avec `web` (nginx de base) et un conteneur qui écoute sur `127.0.0.1` ; vérifier que le port publié atteint nginx et que nginx atteint le conteneur.
2. Front en `/api` et `proxy.conf.json`.
3. Image Node, `.dockerignore`, services `chromadb`, `api` et `mcp-server`.
4. Service `init` : secrets, modèle, `migrate:deploy`, `seed --skip-if-seeded`, indexation.
5. Image du front et configuration de nginx.
6. `.env.demo.example`, `DEMO_PORT`, `.gitattributes`, `docs/lancer-la-demo.md` ; essai complet depuis un clone neuf, sans Node installé.
7. *(facultatif)* Service `mcp-stdio` pour brancher Claude Desktop sur la démo (`docker compose run --rm -i`).
8. *(facultatif)* Images toutes faites sur GHCR (option b), si le premier lancement s'avère trop long.

**Corrections à faire**

- `.claude/rules/docker.md` : « Fichier : `compose.yaml` à la racine » devient « `compose.yaml` (dev, ChromaDB seul) et `compose.demo.yaml` (démo, [ADR-0018](../../docs/adr/0018-conteneurisation-demo-locale.md)) » ; la règle « L'API et le serveur MCP ne sont conteneurisés que si un ADR le décide » renvoie vers l'ADR-0018.
- `CLAUDE.md` : la stack indique « Docker Compose (ChromaDB seulement) » ; la structure et la table des commandes ne parlent pas de la démo. À compléter.
- Recap, ligne « Conteneurs » des choix techniques : « ChromaDB en dev ; toute l'application pour la démo, lançable par le jury avec Docker seul ([ADR-0018](adr/0018-conteneurisation-demo-locale.md)) ».

## Révision du 2026-12-16

**Contexte.** L'essai du réseau partagé (incrément n° 1) a montré un conflit sur le port 4200. Sous Windows, `ng serve` écoute sur `[::1]:4200` (IPv6) et la démo sur `127.0.0.1:4200` (IPv4) : les deux démarrent sans erreur. Mais quand les deux tournent, `http://localhost:4200` tombe sur `ng serve`, sans aucun message, et la démo semble ne pas répondre. Le jury peut aussi avoir un autre outil sur le port 4200, le port par défaut d'Angular.

**Décision.** **Le port par défaut de la démo est 8080, à l'extérieur comme à l'intérieur du conteneur `web` ; `DEMO_PORT` permet toujours d'en choisir un autre.**

**Justification.** Le dev peut garder son environnement ouvert pendant la démo (justification 8). 8080 est aussi le port d'écoute de l'image `nginx-unprivileged` : un seul nombre à retenir. `WEB_ORIGIN` suit toujours `DEMO_PORT`, donc la garde d'origine (ADR-0009) n'est pas touchée.

**Règles modifiées.** Celles qui citaient 4200 : `DEMO_PORT=8080` dans `.env.demo.example`, port publié `127.0.0.1:${DEMO_PORT:-8080}:8080`, `WEB_ORIGIN=http://localhost:${DEMO_PORT:-8080}`, nginx écoute sur 8080.

## Écarts à l'implémentation (2026-12-16)

Relevés par les relecteurs (`code-reviewer` et `security-auditor`) sur les incréments n° 1 à 6. La décision ne change pas ; les règles ci-dessus sont mises à jour.

| Règle de départ | Ce qui est fait | Pourquoi |
|---|---|---|
| Secrets générés par `node:crypto`, en base64url | `openssl rand -hex 32`, écrit sous un nom temporaire puis renommé | `openssl` est déjà dans l'image (pour Prisma). L'hexadécimal ne contient que `[0-9a-f]` : le fichier se charge sans risque par `.` dans un shell. L'écriture en deux temps évite un fichier vide gardé pour toujours si `openssl` échoue |
| `init` teste la présence des fichiers du modèle avant de lancer `models:download` | `models:download` saute lui-même un fichier déjà là **dont le SHA-256 est le bon** | Plus simple (une commande dans `init`), plus sûr (un fichier abîmé est retéléchargé), utile aussi en dev. La phrase du contexte « télécharge toujours » décrit l'état d'avant |
| Proxy de `ng serve` vers `http://localhost:3000` | Vers `http://127.0.0.1:3000` | L'API n'écoute qu'en IPv4 ; sous Windows, Node peut résoudre `localhost` en `[::1]` et le proxy tomberait sur une connexion refusée |
| Un `.gitattributes` pour `*.sh`, `Dockerfile`, `*.conf` | Rien d'ajouté | Le `.gitattributes` existant impose déjà `LF` partout (vérifié par `git ls-files --eol`) |
| ChromaDB : même configuration que `compose.yaml` | Sa configuration (`docker/chroma-demo.yaml`) le fait écouter sur `127.0.0.1` seulement | Sans elle, il écoute sur toutes les interfaces du réseau partagé, sans authentification : sous Linux (Docker Engine), un autre compte de la machine pourrait le joindre par l'adresse du conteneur et y glisser des sections piégées. Vérifié par un essai : sur `127.0.0.1` il répond, par l'adresse du conteneur la connexion est refusée |
| nginx : aucune règle sur les en-têtes | `server_tokens off` ; pour les fichiers du front seulement : `X-Frame-Options`, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy` | Helmet ne couvre que les réponses de l'API. Pas sur `/api/`, où les deux enverraient des valeurs différentes |

Points relevés et laissés tels quels, assumés en V1 : la clé Anthropic est visible par `docker inspect` pour qui a accès au démon Docker de la machine ; `mcp-server` reçoit aussi `SESSION_SECRET` (un seul fichier de secrets, plus simple) ; le cookie de session est partagé entre la démo et le dev (les cookies ne tiennent pas compte du port : passer de l'un à l'autre demande de rechoisir son formateur) ; CORS ne sert plus dans l'API, à retirer à part.

## Liens

- [ADR-0002](0002-version-sdk-mcp.md) — serveur MCP en Streamable HTTP, écoute sur `127.0.0.1`, jeton partagé
- [ADR-0005](0005-ingestion-documents-pdf.md) — taille maximale des PDF importés
- [ADR-0008](0008-socle-nestjs.md) — API lancée par `tsx`, sans compilation
- [ADR-0009](0009-identite-simulee-cookie-signe.md) — gardes d'hôte et d'origine, cookie de session
- [Spécification Compose, `network_mode`](https://docs.docker.com/reference/compose-file/container-spec/)
- [Image `node`](https://hub.docker.com/_/node), [image `nginx`](https://hub.docker.com/_/nginx), [image `nginx-unprivileged`](https://hub.docker.com/r/nginxinc/nginx-unprivileged)
