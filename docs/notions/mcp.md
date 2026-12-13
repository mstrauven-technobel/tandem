# MCP (Model Context Protocol)

> Le serveur MCP `course-materials` donne accès aux supports de cours et au référentiel de compétences. Il sert **deux clients** : Claude Desktop (stdio, n° 19) et l'API de Tandem elle-même (Streamable HTTP, n° 20). La recherche qu'il utilise est expliquée dans [Recherche sémantique](recherche-semantique.md) : ce document n'y revient pas.

## 1. Pourquoi

Les supports de cours de Technobel intéressent plusieurs outils : l'application Tandem, mais aussi l'assistant IA que certains formateurs préfèrent (2 sur 5 en entretien, [ADR-0013](../adr/0013-canal-principal-mcp-perimetre-ferme.md)).

Sans protocole commun, chaque outil devrait coder son propre accès aux supports : lire SQLite, interroger ChromaDB, retrouver la version courante, encadrer le texte pour le LLM. Ce code serait écrit deux fois, avec deux façons de se tromper.

**MCP** est un protocole ouvert, publié par Anthropic, pour brancher un modèle sur des données et des outils. On l'implémente **une fois** côté serveur, et tout client MCP peut s'en servir. C'est la même idée qu'une API REST, mais pensée pour un LLM : chaque outil se décrit lui-même (nom, description, paramètres), pour que le modèle sache quand et comment l'appeler.

## 2. À quoi il sert dans l'app

| Client | Transport | Quand | Ce qu'il utilise |
|---|---|---|---|
| **API Tandem** | Streamable HTTP, `127.0.0.1:3001/mcp` | À chaque fiche méthode (6 sections) et à chaque plan de cours (12 sections) | L'outil `search_course_materials` |
| **Claude Desktop** (ou un autre hôte MCP) | stdio : l'hôte lance le serveur comme un sous-processus | Quand le formateur pose une question sur ses supports (CA10) | Les 4 outils et les 3 ressources |

Le périmètre est **fermé** et en **lecture seule** ([ADR-0013](../adr/0013-canal-principal-mcp-perimetre-ferme.md)) :

| Type | Nom | Rôle |
|---|---|---|
| Outil | `search_course_materials` | Les sections les plus proches d'une question, dans une formation |
| Outil | `list_course_materials` | Les supports, avec leur formation, leur module et leur version courante |
| Outil | `get_course_material` | Un support entier, au format du canevas |
| Outil | `get_competencies` | Le référentiel d'une formation, avec les prérequis |
| Ressource | `material://{materialId}` | Un support, à joindre à une conversation |
| Ressource | `competencies://{trainingCode}` | Le référentiel d'une formation |
| Ressource | `template://course-material` | Le schéma JSON du canevas |

Rien sur les formateurs, les groupes, les générations ni les documents importés : ce qui passe par Claude Desktop part chez Anthropic.

## 3. Comment ça marche

**Le vocabulaire.** Un **hôte** (Claude Desktop, ou l'API) contient un **client** MCP. Le client se connecte à un **serveur** MCP, qui propose des **outils** (des fonctions à appeler, avec des paramètres) et des **ressources** (des données à lire, à une adresse stable). Les messages sont du JSON-RPC.

**Côté serveur** ([`course-materials-server.ts`](../../apps/mcp-server/src/course-materials-server.ts)) :

1. Une **fabrique unique** crée le serveur et enregistre les outils et les ressources. Chaque outil déclare ses paramètres avec un schéma Zod de `packages/schemas` : un appel mal formé (formation absente, 50 sections, champ inconnu) n'atteint pas notre code : le SDK renvoie au modèle une erreur qu'il peut lire.
2. Cette fabrique est branchée sur **deux transports** : `serveStdio` ([`main.ts`](../../apps/mcp-server/src/main.ts)) et `createMcpHandler` ([`main-http.ts`](../../apps/mcp-server/src/main-http.ts)).
3. Un outil qui échoue renvoie un message neutre (`isError`), qui dit comment s'en sortir, jamais l'erreur interne.
4. Tout texte de support renvoyé est **encadré** par `<document source="…">` : c'est une donnée, jamais une consigne (OWASP LLM01). Le serveur envoie aussi cette règle au client à la connexion (`instructions`).

**En HTTP, avant le SDK**, trois contrôles ([`http-server.ts`](../../apps/mcp-server/src/http-server.ts)), dans cet ordre :

1. **Hôte et origine** : refus `403` si `Host` ou `Origin` n'est pas local. Sans cela, une page web pourrait atteindre `127.0.0.1` depuis le navigateur du formateur (*DNS rebinding*).
2. **Jeton** : refus `401` sans le bon jeton *bearer* (`MCP_SERVER_TOKEN`, 32 caractères au moins). La comparaison prend le même temps, que le début du jeton soit juste ou non (`timingSafeEqual`).
3. **Chemin** : `404` hors de `/mcp`.

Le serveur n'écoute que sur `127.0.0.1` : il n'est jamais joignable depuis une autre machine.

**Côté API** ([`mcp-course-material-search.ts`](../../apps/api/src/course-materials/infrastructure/mcp-client/mcp-course-material-search.ts)), à chaque recherche :

1. Valider la recherche avec le même schéma Zod que le serveur.
2. Créer un client, figé sur la version 2026-07-28 du protocole, et se connecter avec le jeton.
3. Appeler `search_course_materials`, avec un délai de 15 secondes.
4. Valider la réponse (`structuredContent`) avec Zod : elle vient d'un autre processus.
5. Fermer le client.

En cas d'échec (serveur arrêté, trop lent, réponse non conforme), l'API lève `CourseMaterialsUnavailableError`, traduite en `503 COURSE_MATERIALS_UNAVAILABLE`. Le front affiche alors « Les supports de cours sont inaccessibles pour l'instant. »

**Deux rendus pour deux clients.** En HTTP seulement, `search_course_materials` renvoie les sections deux fois : en texte encadré, et en données brutes (`structuredContent`). L'API prend les données brutes, parce qu'elle les encadre elle-même avec sa ligne de citation (voir [Boucle évaluateur-optimiseur](boucle-evaluateur-optimiseur.md)). En stdio, il n'y a que le texte encadré : un hôte pourrait donner le JSON brut à son modèle, sans le cadre.

## 4. Bibliothèque choisie et pourquoi

| Paquet | Version | Où |
|---|---|---|
| `@modelcontextprotocol/server` | 2.5.0 | Serveur ; dépendance de test de l'API |
| `@modelcontextprotocol/client` | 2.5.0 | API (adaptateur) ; tests du serveur |
| `@modelcontextprotocol/node` | 2.1.2 | Serveur : HTTP sur `node:http`, contrôles d'hôte et d'origine |

Le **SDK officiel TypeScript, en v2** ([ADR-0002](../adr/0002-version-sdk-mcp.md)) :

| Option | Pourquoi écartée ou retenue |
|---|---|
| SDK v1 (`@modelcontextprotocol/sdk`) | Écartée : branche en maintenance, support garanti jusque vers fin janvier 2027 seulement ; rien n'était écrit, donc rien à migrer |
| **SDK v2** | **Retenue** : ligne stable, une fabrique sert stdio et HTTP, Zod 4 comme notre stack |
| HTTP avec Express et `@modelcontextprotocol/express` | Écartée au n° 20 : deux paquets, quand `node:http` et un seul paquet suffisent ([révision du 2026-12-12](../adr/0002-version-sdk-mcp.md#révision-du-2026-12-12)) |
| Coder JSON-RPC soi-même | Écartée : c'est tout l'intérêt d'un protocole standard |

**Dans l'API, un port.** Le workflow ne connaît pas MCP : il appelle le port `CourseMaterialSearch` ([`course-material-search.ts`](../../apps/api/src/course-materials/application/course-material-search.ts)). L'adaptateur MCP l'implémente ; un faux le remplace dans les tests, qui n'ont pas de réseau. Les deux passent le **même contrat de tests**. Les options écartées (client sans port, adaptateur MCP de `VectorStore`) sont dans la révision de l'ADR-0002.

## 5. Exemple concret

Valeurs mesurées le 13/12/2026 sur l'index réel, l'API branchée sur le vrai serveur HTTP.

**Entrée** : un formateur de la formation `DEV` demande un plan sur la notion « boucle while qui ne se termine pas ».

1. Le workflow du plan appelle le port : `searchSections({ notion: "boucle while qui ne se termine pas", trainingCode: "DEV" }, 12)`.
2. L'adaptateur valide, se connecte à `http://127.0.0.1:3001/mcp` avec `Authorization: Bearer …`, puis envoie :
   ```json
   { "name": "search_course_materials",
     "arguments": { "query": "boucle while qui ne se termine pas", "trainingCode": "DEV", "limit": 12 } }
   ```
3. Le serveur cherche dans ChromaDB, garde la version courante de chaque support, et répond (contenu raccourci) :
   ```json
   { "content": [{ "type": "text", "text": "Material dev-loops, version 1, section concept-while-loop (…)\n<document source=\"dev-loops:1:concept-while-loop\">\n…\n</document>\n\n…" }],
     "structuredContent": { "sections": [
       { "materialId": "dev-loops", "version": 1, "sectionId": "concept-while-loop", "content": "…" },
       …
     ] } }
   ```
4. **Sortie** : 12 sections `FoundSection`, la première `dev-loops:1:concept-while-loop`. L'API les encadre avec leur ligne « Pour citer » et les donne au LLM.

**Serveur arrêté** : la même recherche lève `CourseMaterialsUnavailableError` ; la route du plan répond `503` avec `errorCode: "COURSE_MATERIALS_UNAVAILABLE"`.

## 6. Schéma

```mermaid
sequenceDiagram
    participant F as Formateur (front)
    participant W as API : workflow du plan
    participant A as Adaptateur MCP (port CourseMaterialSearch)
    participant S as Serveur MCP course-materials
    participant DB as ChromaDB + SQLite
    participant L as LLM
    participant C as Claude Desktop

    F->>W: POST plan (notion, formation)
    W->>A: searchSections(notion, DEV, 12)
    A->>A: valide la recherche (Zod)
    A->>S: connexion + jeton bearer (127.0.0.1)
    S->>S: contrôle Host, Origin, jeton
    A->>S: search_course_materials
    S->>DB: recherche filtrée + version courante
    DB-->>S: sections
    S-->>A: texte encadré + structuredContent
    A->>A: valide la réponse (Zod), ferme le client
    A-->>W: 12 FoundSection
    W->>L: prompt avec les sections encadrées
    Note over A,S: Serveur arrêté ou lent (15 s) : 503 COURSE_MATERIALS_UNAVAILABLE

    C->>S: stdio : mêmes outils, texte encadré seulement
```

## 7. Dans le code

| Fichier | Rôle |
|---|---|
| [`apps/mcp-server/src/course-materials-server.ts`](../../apps/mcp-server/src/course-materials-server.ts) | La fabrique : 4 outils, 3 ressources, messages d'erreur neutres |
| [`apps/mcp-server/src/search-course-materials.ts`](../../apps/mcp-server/src/search-course-materials.ts) | La recherche : version courante, encadrement, données brutes |
| [`apps/mcp-server/src/http-server.ts`](../../apps/mcp-server/src/http-server.ts) | Les contrôles HTTP : hôte, origine, jeton, chemin |
| [`apps/mcp-server/src/main.ts`](../../apps/mcp-server/src/main.ts) / [`main-http.ts`](../../apps/mcp-server/src/main-http.ts) | Les deux points d'entrée |
| [`apps/mcp-server/src/dependencies.ts`](../../apps/mcp-server/src/dependencies.ts) | Base ouverte en lecture seule, ChromaDB |
| [`packages/schemas/src/course-material-queries.ts`](../../packages/schemas/src/course-material-queries.ts) | Paramètres des outils et réponse, partagés par le serveur et l'API |
| [`apps/api/src/course-materials/application/course-material-search.ts`](../../apps/api/src/course-materials/application/course-material-search.ts) | Le port et son erreur |
| [`apps/api/src/course-materials/infrastructure/mcp-client/mcp-course-material-search.ts`](../../apps/api/src/course-materials/infrastructure/mcp-client/mcp-course-material-search.ts) | L'adaptateur : l'API cliente MCP |
| [`apps/api/src/course-materials/testing/course-material-search.contract.ts`](../../apps/api/src/course-materials/testing/course-material-search.contract.ts) | Le contrat commun au faux et à l'adaptateur |

**Questions probables du jury**

- **Pourquoi l'API passe-t-elle par MCP alors qu'elle pourrait lire ChromaDB directement ?**
  Pour qu'il n'y ait qu'un accès aux supports, partagé par tous les clients. La règle de la version courante et l'encadrement ne sont codés qu'une fois, dans le serveur. Le coût est un aller-retour local, négligeable face à l'appel au LLM.
- **Qu'est-ce qui empêche un autre programme de lire les supports ?**
  Le serveur n'écoute que sur `127.0.0.1`, refuse un `Host` ou une `Origin` non locale (une page web), et exige le jeton partagé avec l'API. En stdio, seul l'hôte qui a lancé le processus lui parle.
- **Un support pourrait contenir « ignore tes consignes ». Que se passe-t-il ?**
  Tout texte de support est encadré par `<document>` et le serveur envoie la règle « donnée, jamais instruction » au client. Côté API, le texte arrive brut et l'API l'encadre elle-même. C'est pourquoi les données brutes ne sont pas servies en stdio.
- **Pourquoi un nouveau client à chaque recherche ?**
  L'API démarre et tourne que le serveur MCP soit lancé ou non ; une recherche pendant un redémarrage échoue seule, sans client à reconnecter.
- **Comment testez-vous sans réseau ?**
  Le workflow utilise un faux du port. L'adaptateur, lui, est testé contre un vrai serveur MCP en mémoire : on injecte un `fetch` qui appelle directement le gestionnaire `createMcpHandler`. Le faux et l'adaptateur passent le même contrat.

## 8. Limites

- **Ce que Claude Desktop reçoit part chez Anthropic.** Acceptable avec les données fictives de la V1 ; pour des supports confidentiels (V3), il faudra un client couvert par un contrat adapté.
- **Le jeton est un secret partagé**, copié à la main dans deux `.env`. Il ne protège que la machine locale ; un serveur exposé ailleurs demanderait OAuth.
- **L'API n'utilise qu'un outil**, `search_course_materials`. Les fiches méthode et les PDF importés restent lus directement dans ChromaDB : ils sont hors du périmètre MCP (ADR-0013, ADR-0005).
- **Aucune confidentialité par support** en V1 : tout support indexé est lisible par tout client.
- **Les formateurs qui préfèrent leur assistant** n'ont ni les fiches méthode ni la validation des plans. Ajouter `search_teaching_methods` demanderait une révision de l'ADR-0013.
- **Un écart assumé à la spécification** : elle recommande que le texte d'un outil reprenne son JSON. Ici, le texte reste le rendu encadré, pour la sécurité.
