# ADR-0002 — Version du SDK MCP TypeScript

- **Statut :** accepté
- **Date :** 2026-11-30

## Contexte

Tandem utilise MCP de deux côtés :

- le **serveur** `course-materials` (`apps/mcp-server`), en lecture seule, qui expose les supports ;
- le **client** MCP de l'API NestJS, qui interroge ce serveur.

Le serveur doit accepter deux transports :

- **stdio**, pour Claude Desktop (démo de réutilisation) ;
- **Streamable HTTP**, pour l'API NestJS, en écoute sur `127.0.0.1` ou protégé par un jeton.

Le récapitulatif indiquait « SDK 1.x ». Depuis, le SDK officiel a publié une v2, et aucun code n'est encore écrit : il n'y a rien à migrer.

## Options

| Critère | v1 (`@modelcontextprotocol/sdk` 1.32.x) | v2 (`@modelcontextprotocol/server` + `@modelcontextprotocol/client` 2.4.x) |
|---|---|---|
| Statut | Branche `v1.x` : correctifs de bugs et de sécurité garantis **au moins 6 mois après la sortie de la v2** (27/07/2026), donc jusque fin janvier 2027 environ | **Ligne stable actuelle** (branche `main`) |
| Spécification MCP | Ère 2025 (handshake `initialize`) | Ère 2026-07-28 **et** ère 2025, servies par les mêmes points d'entrée |
| stdio | `StdioServerTransport` | `serveStdio(factory)` (`@modelcontextprotocol/server/stdio`), accepte aussi les clients 2025 sauf `legacy: 'reject'` |
| Streamable HTTP | `StreamableHTTPServerTransport` | `createMcpHandler(factory)`, accepte aussi les clients 2025 par défaut (`legacy: 'stateless'`) |
| Intégration HTTP | À câbler soi-même | Paquets intermédiaires officiels : `@modelcontextprotocol/express` (NestJS tourne sur Express par défaut), `fastify`, `hono`, `node` |
| Zod | Zod 3.25 ou 4 (dépendance *peer*) | Zod ^4.2 (dépendance directe), aligné sur notre stack |
| Modules | CommonJS et ESM | CommonJS et ESM (`exports` `import` et `require`) : compatible NestJS |
| Node | 18 minimum | 20 minimum (on vise 24 LTS) |
| Exemples et documentation | Documentation v1 | Exemples exécutables par cas d'usage, guide de migration, et la référence `node_mcp_server_v2.md` du skill `mcp-builder` |

## Vérification demandée : stdio et Streamable HTTP en v2

Vérifié le 30/11/2026 dans le dépôt [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) (branche `main`) et sur npm :

- **Les deux transports sont couverts.** Les exemples de la v2 indiquent « stdio + http » pour la quasi-totalité des cas, et l'exemple `dual-era` sert la même fabrique de serveur sur les deux transports.
- **Compatibilité avec les clients existants.** Une connexion choisit son ère une seule fois, au démarrage. `serveStdio` et `createMcpHandler` acceptent aussi l'ère 2025 par défaut. Un client resté sur l'ancien protocole, comme une version de Claude Desktop qui ne parlerait pas encore la spec 2026-07-28, peut donc se connecter sans configuration.
- **Client de l'API** : `versionNegotiation: { mode: 'auto' }` teste la nouvelle ère et retombe sur l'ancienne si besoin. Comme on contrôle les deux côtés, on peut **figer l'ère 2026-07-28** côté client (`{ pin: '2026-07-28' }`).

## Exemples officiels utiles pour Tandem

Tous dans [`examples/`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples) :

| Exemple | Ce qu'il montre | Pour Tandem |
|---|---|---|
| [`server-quickstart`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/server-quickstart) / [`client-quickstart`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/client-quickstart) | Serveur et client minimaux | Point de départ |
| [`dual-era`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/dual-era) | Une fabrique, les deux ères, stdio **et** HTTP | **Structure de notre serveur**, à lire en premier |
| [`resources`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/resources) | Ressources statiques et à gabarit (*templated*), list/read | `material://`, `competencies://`, `template://` |
| [`schema-validators`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/schema-validators) | Zod et `outputSchema` | Paramètres validés par `packages/schemas` |
| [`bearer-auth`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/bearer-auth) / [`bearer-auth-web`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/bearer-auth-web) | Jeton *bearer*, réponse `401`, contrôles d'hôte et d'origine | Protection du transport HTTP |
| [`json-response`](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples/json-response) | `createMcpHandler({ responseMode: 'json' })` | Mode le plus simple pour nos outils en lecture seule (pas de streaming) |

## Décision

**SDK MCP v2 : `@modelcontextprotocol/server` pour `apps/mcp-server`, `@modelcontextprotocol/client` pour l'API NestJS.**

## Justification

1. **Rien à migrer.** Choisir la v1 aujourd'hui reviendrait à démarrer sur une branche en maintenance, dont le support garanti s'arrête à peu près au moment de la soutenance.
2. **Les deux transports sont couverts, avec compatibilité ascendante par défaut.** Claude Desktop peut se connecter quelle que soit l'ère qu'il parle.
3. **Moins de code à écrire.** `createMcpHandler`, `serveStdio` et le paquet intermédiaire Express remplacent le câblage manuel des transports (cf. Ponytail).
4. **Zod 4** est déjà la version de notre stack.

## Conséquences

**Positives**

- Une seule fabrique de serveur, branchée sur deux points d'entrée (stdio et HTTP).
- On suit la spécification actuelle et la documentation principale du SDK.

**Négatives et risques**

- **La v2 a quatre mois.** Ses exemples sont moins nombreux sur le web, et Claude, comme les tutoriels, connaît mieux la v1. Règle : **ne jamais mélanger** les imports `@modelcontextprotocol/sdk/...` (v1) avec ceux de la v2. On s'appuie sur la doc v2 et sur `node_mcp_server_v2.md` du skill `mcp-builder`.
- **Compatibilité réelle avec Claude Desktop à tester tôt** (premier incrément du serveur MCP). La compatibilité de la v2 avec l'ère 2025 est documentée, mais doit être vérifiée sur notre poste.

## Règles d'implémentation

- Une **fabrique de serveur unique**, qui ne dépend pas de l'ère, branchée sur `serveStdio` et `createMcpHandler`.
- **HTTP** : écoute sur `127.0.0.1`, contrôles d'hôte et d'origine, jeton *bearer* si le serveur est exposé hors de la machine (cf. `bearer-auth-web`).
- **Client de l'API** : ère figée à `2026-07-28` (on contrôle les deux côtés).
- Outils et ressources en lecture seule, périmètre fermé : voir la section Tandem du skill `mcp-builder`.
- **Tester** avec MCP Inspector et avec Claude Desktop.

## Révision du 2026-12-12

La décision ne change pas (SDK v2). Le n° 20 branche l'API sur le serveur en Streamable HTTP. Trois points s'ajoutent.

**1. Un port `CourseMaterialSearch` dans l'API.** Le workflow lisait les sections dans ChromaDB (`VectorStore`) et filtrait la version courante lui-même. Il les lit maintenant par le serveur MCP. Les tests n'ont pas de réseau (`testing.md`) : il leur faut un faux, donc un port.

| Option | Pour | Contre | Retenue |
|---|---|---|---|
| **Port `CourseMaterialSearch`** (application de `course-materials`), adaptateur client MCP, faux et contrat de tests communs | Remplacement réel (ChromaDB direct → MCP) ; le workflow ne connaît pas MCP ; faux vérifié par le même contrat que l'adaptateur | Un port de plus dans la liste | **Oui** |
| Client MCP injecté sans port | Moins de fichiers | Les tests remplacent une classe à la main : un port qui ne dit pas son nom | Non |
| Adaptateur MCP de `VectorStore` | Aucun port nouveau | `VectorStore` cherche aussi les fiches méthode et les documents importés, hors MCP (ADR-0013, ADR-0005) : adaptateur à moitié vide | Non |

**2. Un client par recherche.** Connexion, appel de `search_course_materials`, fermeture. L'API démarre et continue de tourner que le serveur MCP soit démarré ou non ; une recherche pendant son redémarrage échoue seule. Le coût est un aller-retour local de plus, négligeable face à l'appel au LLM.

**3. Le transport HTTP, vérifié le 2026-12-12 sur npm** (`@modelcontextprotocol/node` 2.1.2, `server` et `client` 2.5.0) :

- côté serveur, `node:http` avec `@modelcontextprotocol/node` (`toNodeHandler`, contrôles d'hôte et d'origine), plutôt qu'Express et deux paquets ;
- un jeton *bearer* partagé (`MCP_SERVER_TOKEN`, 32 caractères minimum), en plus de l'écoute sur `127.0.0.1` : un autre processus de la machine ne lit pas les supports ;
- seule l'ère 2026-07-28 est servie en HTTP (`legacy: 'reject'`) ; Claude Desktop passe par stdio, qui garde les deux ères ;
- en HTTP seulement, `search_course_materials` déclare un `outputSchema` et renvoie les sections brutes en `structuredContent`, que l'API encadre elle-même ; le bloc texte reste le rendu encadré, pour le modèle d'un assistant (LLM01), un écart assumé au « SHOULD » de la spécification. En stdio, pas de `structuredContent` : un hôte pourrait donner ce JSON brut à son modèle.

**Règles d'implémentation ajoutées**

- Le port parle métier : `searchSections({ notion, trainingCode }, limit)` renvoie des `FoundSection` (`packages/schemas`), sans type du SDK.
- L'adaptateur valide la recherche avant l'envoi (`CourseMaterialSearchSchema`) et la réponse à l'arrivée (`CourseMaterialSearchResultSchema`) : c'est une donnée d'un autre processus.
- La version courante (CA7) n'est filtrée qu'à un endroit : le serveur MCP.
- `MCP_SERVER_URL` ne désigne que `127.0.0.1`, l'adresse où le serveur écoute : le jeton part avec chaque requête.
- Le faux valide la recherche avec le même schéma que l'adaptateur, et le contrat le vérifie : une recherche que le serveur refuserait échoue aussi dans les tests.
- Serveur arrêté, trop lent (15 s) ou en échec, réponse non conforme : `CourseMaterialsUnavailableError`, que l'API traduit en `503 COURSE_MATERIALS_UNAVAILABLE`.
- `@modelcontextprotocol/server` est une dépendance de test de l'API : l'adaptateur passe le contrat contre un serveur de remplacement, sans réseau.

## Liens

- [ADR-0001 — SDK d'accès au LLM](0001-choix-sdk-llm.md)
- [Récapitulatif du projet](../recap-copilote-pedagogique.md), section « Serveur MCP »
- [Documentation v2 du SDK](https://ts.sdk.modelcontextprotocol.io/v2/) et [guide de migration v1 → v2](https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2)
