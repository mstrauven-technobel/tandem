# ADR-0009 — Identité simulée en V1 : cookie de session signé, garde globale et contrôle de l'origine

- **Statut :** accepté
- **Date :** 2026-12-07
- **Révision :** 2026-12-08, garde de l'en-tête `Host` contre le DNS rebinding, liste publique des formateurs (voir [Révision du 2026-12-08](#révision-du-2026-12-08))

## Contexte

En V1, le formateur ne se connecte pas : il choisit un formateur fictif dans le front. Le port `IdentityProvider` est prévu pour cela, avec un adaptateur « sélection d'un formateur fictif » en V1 et un fournisseur OpenID Connect en V3 (recap, section « Ports prévus »).

Deux règles encadrent ce choix :

- **A01** (`.claude/rules/security.md`) : chaque requête qui lit des groupes ou des plans filtre par le `trainerId` de l'utilisateur courant, et **on ne fait jamais confiance à un `trainerId` venant du client**. Or, en V1, c'est bien le front qui transmet le choix fait dans le front.
- **A07** (recap, OWASP) : pas de mot de passe maison ; l'authentification réelle arrive avec OIDC en V3.

Les identifiants des formateurs sont des UUID créés à l'amorçage : on ne peut pas fixer un formateur dans la configuration.

Faits vérifiés le 2026-12-07 (npm, sources des paquets, code de NestJS dans le dépôt) :

- **`cookie-parser` 1.4.7** (équipe d'Express) dépend de `cookie` 0.7.2 et de `cookie-signature` 1.0.6. La signature est un **HMAC-SHA256** avec le secret, préfixée par `s:`. La vérification compare les empreintes SHA-1 des deux valeurs, ce qui évite de deviner la signature en mesurant le temps de réponse. Une valeur JSON peut être signée : le cookie lu est déjà converti en objet (`req.signedCookies`). `@types/cookie-parser` 1.4.10.
- **`@nestjs/platform-express` 12** active, en plus du JSON, la lecture des formulaires HTML (`express.urlencoded`) ; multer lit les envois de fichiers par formulaire (`multipart/form-data`). Un formulaire HTML peut donc atteindre l'API sans requête préalable de CORS.
- **Pour un navigateur, `localhost:4200`, `localhost:3000` et `localhost:5000` sont le même site** : les ports ne comptent pas. `SameSite=Strict` n'empêche donc pas une autre application locale d'envoyer le cookie avec un formulaire. CORS l'empêche seulement de lire la réponse, pas de déclencher l'action.

## Options

| Critère | **A. Cookie signé, sans état côté serveur** | B. Session enregistrée en base | C. Jeton JWT dans l'en-tête `Authorization` |
|---|---|---|---|
| Principe | Le cookie contient `{ trainerId, expiresAt }`, signé | Le cookie contient un identifiant aléatoire ; une table `sessions` garde le formateur et l'expiration | Le front garde un jeton et l'envoie à chaque requête |
| Déconnexion | Efface le cookie ; une copie volée reste valable jusqu'à son expiration | Vraie révocation : la ligne est supprimée | Pas de révocation sans liste noire |
| Vol par une faille XSS | Impossible (`httpOnly`) | Impossible (`httpOnly`) | Possible : le jeton est lisible par le JavaScript du front |
| Coût | 1 dépendance, une garde, un contrôleur | Plus une migration, une table, un nettoyage des sessions expirées | Une bibliothèque JWT et du stockage côté front |
| Passage à OIDC (V3) | La garde et le cookie restent ; seule l'ouverture de session change | Pareil | Proche des jetons d'accès OIDC, mais exposé au XSS |
| Explication au jury | Simple | Plus complète, plus de code | Schéma déconseillé pour une application web |

Dans les trois cas, une requête forgée depuis une autre application locale reste possible (CSRF, voir Contexte) : il faut un contrôle en plus.

## Décision

**En V1, l'API identifie le formateur par un cookie de session signé (`cookie-parser`, `httpOnly`, `SameSite=Strict`, expiration de 8 h signée dans le cookie), revérifié en base à chaque requête par une garde globale qui refuse par défaut ; toute requête qui modifie quelque chose doit en plus venir de l'origine exacte du front (en-tête `Origin`).**

## Justification

1. **Le client ne choisit plus son identité à chaque requête.** Il la choisit une fois, à l'ouverture de session ; ensuite, l'API ne croit que ce qu'elle a signé elle-même. Un `trainerId` dans un corps, une URL ou un en-tête n'est jamais lu pour décider des droits (A01).
2. **Le cookie est hors de portée du JavaScript du front** (`httpOnly`) : une faille XSS ne peut pas le voler, contrairement à un jeton gardé par le front (option C).
3. **L'expiration est vérifiée par le serveur.** `Max-Age` ne vaut que pour le navigateur ; la date signée dans le cookie borne à 8 h la durée de vie d'une copie volée.
4. **Revérifier le formateur en base** coûte une lecture SQLite et coupe aussitôt la session d'un formateur supprimé.
5. **Le refus par défaut protège les routes futures** : une nouvelle route est fermée tant qu'elle n'est pas marquée `@Public()`.
6. **Le contrôle de `Origin` ferme le trou laissé par `SameSite`.** Les navigateurs envoient toujours cet en-tête sur `POST`, `PUT`, `PATCH` et `DELETE` ; une autre application locale ne peut pas le falsifier. Une dizaine de lignes, plus simples qu'un jeton anti-CSRF.
7. **Pas de table de sessions (option B)** : la révocation n'est pas un besoin de la V1, qui est une démonstration locale avec des formateurs fictifs. OIDC apportera la vraie gestion des sessions en V3.
8. **`cookie-parser` plutôt qu'une signature écrite à la main** : c'est le mécanisme standard d'Express, et ses deux dépendances sont déjà installées avec Express.

## Conséquences

**Positives**

- Le `trainerId` courant est fiable partout : les filtres A01 (`where: { trainerId }`) peuvent s'appuyer dessus.
- En V3, seule l'ouverture de session change (retour du fournisseur OIDC au lieu de `POST /session`) ; la garde, `@CurrentTrainer()` et les routes restent.
- Les requêtes forgées depuis un autre site, ou une autre application locale, sont refusées avant d'atteindre un contrôleur, y compris l'import de PDF.

**Négatives et risques**

- **Pas de révocation** : `DELETE /session` efface le cookie du navigateur, mais une copie volée reste valable jusqu'à son expiration (8 h au plus). Changer `SESSION_SECRET` déconnecte tout le monde.
- **Le cookie est signé, pas chiffré** : le `trainerId` y est lisible. C'est un UUID sans signification, pas une donnée personnelle en soi.
- **Un client hors navigateur** (curl, tests manuels) doit envoyer `Origin` lui-même sur les requêtes qui modifient quelque chose.
- **La liste des formateurs est publique** (`GET /session/trainers`, ajoutée le 2026-12-08) : elle donne les identifiants de tous les formateurs, avec lesquels n'importe quel client local qui envoie le bon `Origin` peut ouvrir une session. La sélection est volontairement non authentifiée en V1 (formateurs fictifs, API sur `127.0.0.1`) ; les identifiants ne sont pas un secret.
- **Une dépendance de plus**, et un secret de plus à gérer : sans `SESSION_SECRET`, l'API ne démarre pas.
- Tant que l'API reste en HTTP local, le cookie n'a pas l'attribut `Secure`.

## Règles d'implémentation

- **Dépendances** (accord du dev le 2026-12-07) : `cookie-parser` 1.4.7 ; en développement, `@types/cookie-parser` 1.4.10. Versions exactes.
- **Configuration** : `SESSION_SECRET` obligatoire, 32 caractères au minimum, **sans valeur par défaut** ; jamais journalisé ni renvoyé. `.env.example` le mentionne sans valeur réelle. Les tests utilisent leur propre secret.
- **Cookie `tandem_session`** : valeur JSON `{ trainerId, expiresAt }`, posée avec `signed: true`, `httpOnly: true`, `sameSite: 'strict'`, `path: '/'`, `maxAge` de 8 h, et `secure` seulement si `WEB_ORIGIN` commence par `https:`.
- **Lecture du cookie** : uniquement dans `req.signedCookies`, jamais dans `req.cookies`. Le contenu est validé par un schéma Zod (UUID, date) ; une valeur invalide ou expirée vaut « pas de session ». L'heure est lue dans l'adaptateur, pas dans un domaine.
- **Port `IdentityProvider`** (`src/identity/`) : `identify(request)` renvoie `{ trainerId, displayName }` ou `undefined`. Il reçoit une vue minimale de la requête (en-têtes et cookies signés), sans type Express. Jeton d'injection `IDENTITY_PROVIDER` ; un faux pour les tests.
- **Formateurs** : l'adaptateur relit le formateur à chaque requête par le service exporté du module `trainers` (règle des modules), jamais par sa table directement. Un formateur absent vaut « pas de session ».
- **Garde d'authentification** (`APP_GUARD`) : refuse par défaut avec un **401** nu. Seules les routes marquées `@Public()` passent sans session. L'identité est attachée à la requête et lue par le décorateur `@CurrentTrainer()`. Aucun contrôleur ne lit un `trainerId` dans le corps, l'URL ou un en-tête pour décider des droits.
- **Garde d'origine** (`APP_GUARD`, déclarée avant celle d'authentification) : sur `POST`, `PUT`, `PATCH` et `DELETE`, refuse avec un **403** nu si l'en-tête `Origin` est absent ou différent de `WEB_ORIGIN`. Elle s'applique aussi aux routes `@Public()`, ouverture de session comprise. Les gardes passent avant multer : un fichier n'est jamais lu pour une requête refusée.
- **CORS** : `credentials: true`, origine exacte `WEB_ORIGIN`, jamais `*`.
- **Routes de session** (simulation V1, remplacées en V3) :
  - `GET /session/trainers` (`@Public()`, *ajouté le 2026-12-08*) : `{ trainerId, displayName }[]`, la liste où le front choisit le formateur. Dans le contrôleur de session et non dans le module `trainers`, pour qu'elle disparaisse en V3 avec la simulation : une liste publique des vrais noms ne doit pas survivre au passage à OIDC.
  - `POST /session { trainerId }` (`@Public()`) : UUID validé par Zod ; formateur inconnu → **401** nu, sans dire s'il existe ; sinon le cookie est posé (**204**).
  - `GET /session` : le formateur courant, `{ trainerId, displayName }`.
  - `DELETE /session` : efface le cookie (**204**).
- **Journalisation** (A09) : l'ouverture et la fermeture d'une session sont journalisées avec le `trainerId` seulement, jamais le nom affiché ni le contenu du cookie.
- **Corrections à faire** : dans le recap, ligne A07 du tableau OWASP, « `IdentityProvider` (simulé en V1) » renvoie vers cet ADR ; dans `.claude/rules/security.md`, une ligne pour CSRF : « Requêtes `POST`, `PUT`, `PATCH`, `DELETE` refusées si `Origin` diffère du front (ADR-0009) ».

## Révision du 2026-12-08

La décision d'origine tient : cookie signé, garde de session qui refuse par défaut, garde d'origine. Elle laisse un trou que la première route `GET` publique rend exploitable.

**Contexte.** L'API écoute sur `127.0.0.1`, mais ne vérifie pas l'en-tête `Host`. Une page piégée (`http://evil.example:3000`) peut faire résoudre son propre nom vers `127.0.0.1` : c'est le **DNS rebinding**. Le navigateur traite alors ses requêtes comme venant de son propre site ; CORS ne s'applique pas. Depuis la route `GET /session/trainers` (`@Public()`, ajoutée le 2026-12-08), une telle page peut lire la liste des formateurs. Le reste est protégé : la garde d'origine refuse les écritures (403), et le cookie, lié à `localhost`, n'est jamais envoyé à `evil.example` (401).

Faits vérifiés le 2026-12-08 :

- Depuis **Chrome 142**, une page publique qui appelle une adresse locale ou de bouclage déclenche une demande d'autorisation ; le navigateur vérifie l'adresse IP résolue, pas seulement le nom ([Local Network Access](https://developer.chrome.com/blog/local-network-access)). Firefox et Safari n'ont pas l'équivalent.
- Le SDK MCP TypeScript a corrigé la même faille (CVE-2025-66414, [GHSA-w48q-cv73-mx4w](https://github.com/modelcontextprotocol/typescript-sdk/security/advisories/GHSA-w48q-cv73-mx4w)) : sa protection n'était pas active par défaut. Son middleware [`hostHeaderValidation`](https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/express/middleware/hostHeaderValidation.html) compare le **nom d'hôte, sans le port**, à une liste (`localhost`, `127.0.0.1`, `[::1]`).

**Options**

| Critère | **A. Garde `Host` globale** | B. Rien, risque consigné | C. Middleware Express |
|---|---|---|---|
| Principe | Une `APP_GUARD`, déclarée avant `OriginGuard` : nom d'hôte hors liste → 403 nu | Le risque est écrit dans les conséquences | Même contrôle dans `configure-app.ts` |
| Ce qui est bloqué | Le rebinding sur toutes les routes, publiques comprises | Rien (Chrome 142+ seulement) | Comme A |
| Code | Environ 15 lignes, 2 tests, sur le modèle de `OriginGuard` | Aucun | Environ 10 lignes, une forme nouvelle dans l'API |
| Explication au jury | Trois gardes dans l'ordre : à qui parle-t-on (`Host`), d'où vient la requête (`Origin`), qui l'envoie (session) | « Données fictives, risque accepté » | Contrôle séparé des deux autres gardes |

**Décision.** **Une garde globale refuse avec un 403 nu toute requête dont le nom d'hôte (en-tête `Host`, sans le port) n'est pas `localhost`, `127.0.0.1` ou `[::1]`, quelle que soit la méthode et y compris sur les routes `@Public()`.**

**Justification.**

1. **Le refus par défaut vaut aussi pour les routes publiques.** Aujourd'hui, seule la liste des formateurs est exposée, avec des noms fictifs. Mais chaque nouvelle route `@Public()` serait lisible par rebinding sans cette garde, comme une route sans `@Public()` serait ouverte sans la garde de session.
2. **Le navigateur ne suffit pas.** Chrome 142 bloque l'attaque, Firefox et Safari non.
3. **Une garde de plus, sur un modèle connu.** Même forme que `OriginGuard`, même réponse nue : rien de nouveau à apprendre ni à expliquer.
4. **Le nom d'hôte seul suffit.** L'attaque change le nom, jamais le port. Ne pas comparer le port évite de lier la garde à `PORT` et suit le SDK MCP, qui aura besoin du même contrôle pour le serveur MCP en HTTP (n° 20).

**Conséquences.**

- *Positive* : les routes publiques présentes et futures ne sont lisibles que par une page servie depuis l'API locale ou le front.
- *Négative* : un client qui appelle l'API par un autre nom (adresse IP de la machine, nom de réseau, conteneur Docker) est refusé. En V1, l'API n'écoute que sur `127.0.0.1` : aucun cas réel. Un déploiement (V3) demandera une liste configurable.
- *Négative* : une requête sans en-tête `Host` (HTTP/1.0, client écrit à la main) est refusée.

**Règles d'implémentation ajoutées**

- **Garde d'hôte** (`src/identity/host.guard.ts`, `APP_GUARD`) : déclarée **avant** `OriginGuard` dans `IdentityModule`, donc avant la garde de session. Elle s'applique à toutes les méthodes et aux routes `@Public()`.
- **Comparaison** : le nom d'hôte est extrait de l'en-tête `Host` en retirant le port (`[::1]:3000` → `[::1]`, `localhost:3000` → `localhost`), en minuscules, puis comparé à une liste fermée `localhost`, `127.0.0.1`, `[::1]`. En-tête absent ou nom hors liste → **403** nu.
- **Pas de configuration en V1** : la liste est une constante du code. Elle passera dans la configuration (`ConfigModule`, schéma Zod) avec le premier déploiement réel (V3).
- **Tests** : un `Host` étranger est refusé sur la route publique `GET /session/trainers` (403) ; `localhost:<port>` et `127.0.0.1:<port>` passent.
- **Correction à faire** : dans `.claude/rules/security.md`, une ligne « **DNS rebinding** : requête refusée si le nom d'hôte de `Host` n'est pas local (ADR-0009, révision du 2026-12-08) ».

## Liens

- [ADR-0008 — Socle de l'API](0008-socle-nestjs.md) : gardes et pipes globaux, `@Inject` explicite, configuration validée par Zod
- `.claude/rules/security.md` : A01, A02, A05, A09
- `.claude/rules/architecture.md` : port `IdentityProvider`, modules qui passent par le service exporté d'un autre
- [`cookie-parser`](https://github.com/expressjs/cookie-parser) et [`cookie-signature`](https://github.com/tj/node-cookie-signature) (sources consultées le 2026-12-07)
