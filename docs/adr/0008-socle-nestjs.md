# ADR-0008 — Socle de l'API : NestJS 12, injection explicite, lancement par tsx

- **Statut :** accepté
- **Date :** 2026-12-07

## Contexte

L'API (`apps/api`) ne contient encore que du code pur et ses tests : ni `main.ts`, ni module NestJS. La route d'import d'un document de référence (n° 9c, 3c) a besoin du socle : démarrage, configuration validée, Helmet, CORS, filtre d'exception global, identité simulée.

Trois questions se posent avant de l'écrire :

1. **Quelle version de NestJS ?** CLAUDE.md prévoit NestJS 11, mais la 12 est sortie depuis.
2. **Comment injecter les dépendances ?** NestJS devine d'habitude ce qu'il faut passer à un constructeur grâce aux types que TypeScript enregistre à la compilation (`emitDecoratorMetadata`). Or ni `tsx`, qui lance déjà l'indexeur et l'amorçage, ni Vitest n'enregistrent ces types.
3. **Comment lancer l'API ?** Node 24 exécute du TypeScript seul (retrait des types), mais pas les décorateurs. Et nos packages (`@tandem/db`, `@tandem/vector-store`…) sont publiés en sources `.ts`, importées avec l'extension `.js`.

Faits vérifiés le 2026-12-07 (npm, notes de version sur GitHub, essai dans un dossier isolé) :

- **NestJS 12.6.3** est la version courante sur npm (`latest`), la 11 est marquée `legacy` (11.2.12). La 12.0.0 est sortie le 2026-08-27, après six mois d'alphas ; 23 correctifs depuis. Les 4 tickets ouverts depuis sur GitHub sont des demandes d'amélioration, aucun bug.
- **NestJS 12 est publié en ESM** et demande Node 20.19 ou plus. Il prend en charge **Standard Schema**, que Zod 4 respecte : `@Body({ schema })` avec `StandardSchemaValidationPipe`, et `ConfigModule.forRoot({ validationSchema })` accepte un schéma Zod.
- `@nestjs/platform-express` 12.6.3 embarque **Express 5.3.0** et **multer 2.5.0**. `@nestjs/config` 12.1.1, Helmet 8.3.0, `reflect-metadata` 0.2.2, `rxjs` 7.8.2, `@types/multer` 2.3.0.
- **Essai** : une petite API (envoi de fichier en mémoire, corps validé par Zod, configuration validée par Zod, Helmet, CORS, filtre sans détail, jeton d'injection remplacé dans un test) passe le typage avec TypeScript 6.0.3 et nos options strictes, tourne avec `tsx` 4.23.15, et ses 4 tests passent avec Vitest 5.1.2 et `@nestjs/testing`. Deux réglages nécessaires : `types: ["node", "multer"]` (sinon le type `Express.Multer.File` est introuvable) et, pour compiler vers un dossier, `rootDir` (exigé par TypeScript 6).
- **`node` seul ne peut pas lancer une API compilée par `tsc`** : l'import de `@tandem/db` échoue (`ERR_MODULE_NOT_FOUND` sur `src/client.js`), car nos packages sont en `.ts` et Node ne remplace pas `.js` par `.ts`. `tsx` le fait.

## Options

| Critère | **A. NestJS 12, `@Inject` explicite, lancement par `tsx`** | B. NestJS 12, `emitDecoratorMetadata` et SWC | C. NestJS 11, comme prévu dans CLAUDE.md |
|---|---|---|---|
| Format des modules | ESM, comme le dépôt | ESM | CommonJS, chargé depuis de l'ESM |
| Validation par Zod | Intégrée (Standard Schema) | Intégrée | Pipe Zod maison à écrire |
| Injection | Un `@Inject(JETON)` sur chaque paramètre de constructeur | Devinée depuis les types | Selon le choix A ou B |
| Outils | Ceux du dépôt (`tsx`, Vitest, `tsc`) | Plus `@swc/core` et `unplugin-swc` pour Vitest et le lancement | Ceux du dépôt |
| Explication au jury | « Rien n'est deviné : chaque dépendance est écrite » | « NestJS lit les types compilés » : mécanisme caché | Version précédente sans raison |
| Risque | Oubli d'un `@Inject` : erreur nette au démarrage | Un outil de plus qui doit rester d'accord avec TypeScript 6 | Fin de maintenance plus proche |

## Décision

**L'API utilise NestJS 12 avec `experimentalDecorators` sans `emitDecoratorMetadata` : chaque dépendance d'un constructeur est injectée par un `@Inject` explicite ; l'API est lancée par `tsx`, `tsc` ne sert qu'au typage, et Zod valide les requêtes (`StandardSchemaValidationPipe`) et la configuration (`ConfigModule`).**

## Justification

1. **La 12 est stable et correspond au dépôt.** Trois mois de correctifs, aucun bug ouvert, et elle est publiée en ESM comme tout Tandem. Rester sur la 11 n'apporterait rien.
2. **Zod partout, sans code maison.** Standard Schema permet d'utiliser nos schémas de `packages/schemas` tels quels, pour les requêtes comme pour la configuration. Pas de `class-validator`, pas de second langage de validation.
3. **L'injection explicite se lit et s'explique.** Un `@Inject(DOCUMENT_EXTRACTOR)` dit exactement quel adaptateur arrive où. C'est aussi ce que nos ports demandent déjà : ils sont injectés par jeton (`architecture.md`), donc avec `@Inject` dans tous les cas.
4. **Aucun outil de plus.** `tsx`, Vitest et `tsc` sont déjà dans le dépôt et fonctionnent tels quels avec cette option. SWC ajouterait deux dépendances pour éviter d'écrire `@Inject`.
5. **`tsx` lance l'API comme il lance déjà l'indexeur et l'amorçage.** Il gère les décorateurs et les imports `.js` de nos packages en `.ts`. La V1 n'a pas de déploiement (démonstration locale) : une compilation vers `dist/` imposerait de compiler aussi chaque package, sans besoin aujourd'hui.

## Conséquences

**Positives**

- Le socle s'écrit avec les outils et les schémas existants.
- Les tests du câblage NestJS tournent dans Vitest comme les autres, sans configuration particulière.
- Les codes d'erreur fermés de l'API peuvent être portés par les exceptions NestJS (`errorCode`).

**Négatives et risques**

- **Un `@Inject` oublié** casse le démarrage. L'erreur est nette (NestJS nomme le paramètre), et un test qui démarre le module la montre avant le dev.
- **Pas de version compilée de l'API.** `tsx` transpile au démarrage : le démarrage est un peu plus lent, sans effet une fois l'API lancée. Un déploiement réel (V3) demandera un ADR : compiler les packages, ou les regrouper avec un outil.
- **Écart avec la documentation de NestJS**, qui montre surtout l'injection devinée. Les exemples devront être adaptés.
- Les hooks de cycle de vie de la 12 sont appelés selon la hiérarchie des modules : ne pas supposer un ordre entre deux modules sans le tester.

## Règles d'implémentation

- **Dépendances** (accord du dev le 2026-12-07) : `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/config`, `reflect-metadata`, `rxjs`, `helmet` ; en développement, `@nestjs/testing` et `@types/multer`. Versions exactes, épinglées comme `unpdf`.
- **`apps/api/tsconfig.json`** : `experimentalDecorators: true`, jamais `emitDecoratorMetadata` ; `types: ["node", "multer"]`.
- **Chaque paramètre de constructeur d'une classe NestJS porte un `@Inject(...)`** : un jeton (`Symbol`) pour un port, la classe pour un service ou `ConfigService`. Les cas d'usage de `application/` ne portent pas de décorateur : le module les construit dans une fabrique (`useFactory`, `inject: [...]`).
- **`reflect-metadata` est importé une seule fois**, en tête de `main.ts` (et du fichier de configuration des tests s'il en faut un).
- **Lancement** : script `start` de `apps/api` = `tsx src/main.ts`. Le script `typecheck` reste `tsc --noEmit`. Pas de `build` en V1.
- **Validation** : `StandardSchemaValidationPipe` en pipe global ; les schémas viennent de `packages/schemas` ou du dossier `presentation/` du module. Pas de `class-validator` ni de `class-transformer`.
- **Configuration** : `ConfigModule.forRoot({ validationSchema })` avec un schéma Zod ; l'API refuse de démarrer si une valeur manque ou est invalide.
- **Worker de lecture des PDF** ([ADR-0005](0005-ingestion-documents-pdf.md)) : il reste chargé en `.ts` et exécuté par Node seul (retrait des types). Il garde donc des types effaçables seulement, pas de décorateur, et n'importe aucun package du dépôt (seulement `node:*` et `unpdf`).
  - *Ajouté le 2026-12-07* : le worker d'indexation des documents importés est une exception. Il est lancé avec `--import tsx` pour charger nos packages, voir la [seconde révision du 2026-12-07 d'ADR-0005](0005-ingestion-documents-pdf.md#seconde-révision-du-2026-12-07).
- **Correction à faire** : dans CLAUDE.md, la ligne Stack passe de « NestJS 11 » à « NestJS 12 (ADR-0008) » ; dans le recap, la ligne « NestJS » du tableau des outils renvoie vers cet ADR.

## Liens

- [Notes de version de NestJS 12.0.0](https://github.com/nestjs/nest/releases/tag/v12.0.0) (consultées le 2026-12-07)
- `.claude/rules/architecture.md` : ports injectés par jeton, `ConfigModule` validé par Zod
- `.claude/rules/security.md` : A05 (Helmet, CORS, filtre d'exception global)
- [ADR-0005 — Ingestion de documents PDF](0005-ingestion-documents-pdf.md) : worker de lecture
- [ADR-0007 — Persistance dans les modules hexagonaux](0007-persistance-modules-hexagonaux.md) : cas d'usage construits avec `PrismaClient`
