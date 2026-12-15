# ADR-0017 — Structure du front : un dossier par composant, suffixes de rôle fermés, une seule source par valeur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Révision :** 2026-12-15, D6 abandonné : les PDF importés s'affichent « Documents de référence » (voir [Révision du 2026-12-15 : libellé des documents importés](#révision-du-2026-12-15--libellé-des-documents-importés)) ; 2026-12-15 également, budget du premier téléchargement : page de choix du formateur chargée à la demande, durée du snack-bar déplacée dans `Shell` (voir [Révision du 2026-12-15 : budget du premier téléchargement](#révision-du-2026-12-15--budget-du-premier-téléchargement))

## Contexte

Le front a grandi écran par écran. Mesure du 15/12/2026 sur `apps/web/src/app` : 111 fichiers, rangés en 12 dossiers de fonctionnalité, tous à plat. Les plus gros : `learner-groups/` (21 fichiers), `reference-documents/` (13), `shared/` (13), `lesson-plan/` (11), `generations/` (10).

Une relecture du dev relève deux gênes :

- **Les fichiers d'un composant se mélangent aux autres.** Un composant compte 3 ou 4 fichiers (`.ts`, `.html`, `.scss`, `.spec.ts`). Dans `learner-groups/`, ceux de 4 composants se suivent avec le service HTTP, le modèle du formulaire, les libellés et le résumé.
- **Le nom ne dit pas toujours le rôle du fichier.** `learner-group-api.ts` et `group-profile-page.ts` le disent, mais pas `home.ts`, `new-request.ts`, `trainer-preferences.ts` ni `group-list.ts`, qui sont pourtant tous des écrans d'une route.

La première idée du dev : des sous-dossiers par rôle (`list/`, `profile/`, `form/`, `page/`) et les suffixes classiques (`.component.ts`, `.service.ts`).

Une revue complète du front (agent `code-reviewer`, 15/12/2026, constats vérifiés dans le code) ne trouve aucun bug bloquant : signals, `inject()`, `@if` / `@for` avec `track`, chaque `subscribe` nettoyé, aucun `innerHTML`, chaque `-model` testé. Elle relève en revanche, comme pour le back :

- **des valeurs du back recopiées** : « de 1 à 600 minutes » écrit en dur (`MAX_DAY_LENGTH_MIN` existe), le titre d'un PDF limité à `200` dans le front et dans le contrôleur, « 20 Mo » et « 200 pages » dans les messages d'erreur (`DOCUMENT_LIMITS` du back), « en une heure » (`QUOTA_WINDOW_MS`) ;
- **des doublons** : les libellés de `GenerationKind` écrits 3 fois, `GET /learner-groups` appelé par deux `-api`, `GET /trainers/me` appelé par `PreferencesApi` et par `TrainingSelect`, le validateur « nombre entier » écrit 3 fois, la phrase qui présente un groupe écrite 3 fois, le format de jour recopié de `shared/dates.ts` ;
- **des types recopiés de `packages/schemas`** : `LevelCounts`, `RequestKind`, `MethodChoice` ;
- **de la logique pure et des libellés dans des composants**, importés par d'autres fonctionnalités : `lesson-plan-editor.ts` importe `KIND_LABELS` du composant d'aperçu, `lesson-plan-preview.ts` importe `sourceLabel` d'un composant de `teaching-method` et `remainingErrorMessage` d'un fichier de `teaching-method` qui contient d'abord les règles du plan ;
- **un composant à six raisons de changer** : `new-request.ts` (354 lignes) et son template (265 lignes) ; `generation-page.ts` (185) et `group-profile-form.ts` (187) mêlent état de la page et calculs purs ;
- **des noms qui s'écartent** : `PlanEditModel` dans `lesson-plan-edit-model.ts`, une entrée `card` qui reçoit une fiche méthode, `saved` avec deux sens ;
- **des verbes hors de la table du glossaire**, qui ne vaut aujourd'hui que pour le back : `setSolutionStatus`, `personas`, `me`, `citations`, `fetchCurrent`, `save()`, `send()`…

Faits vérifiés le 15/12/2026 (`@angular/core` 22.3.3, `@schematics/angular` 22.3.1, angular.dev/style-guide et angular.dev/cli/generate/component) :

- Le guide de style officiel n'emploie ni `.component.ts` ni `.service.ts`. Ses exemples sont `user-profile.ts`, `user-profile.html`, `user-profile.spec.ts` et la classe `UserProfile`. Il ne dit pas que ces suffixes ont été retirés : il ne les mentionne plus.
- Il demande de ranger **par fonctionnalité** et déconseille les dossiers par type de code (`components/`, `directives/`, `services/`).
- Il n'impose pas un dossier par composant. `ng generate component` en crée pourtant un par défaut (`flat: false`).
- `ng generate` accepte `--type` pour ajouter un suffixe au fichier, et `--add-type-to-class-name` (vrai par défaut) pour l'ajouter aussi à la classe.
- `ChangeDetectionStrategy.OnPush` est le réglage par défaut dans cette version (l'ancien mode s'appelle `Eager`) : ne pas l'écrire n'est pas un écart.
- Le suffixe `.model.ts` réservé aux interfaces vient du skill `angular-developer` du projet (`references/naming-conventions.md`), pas du guide officiel.
- `packages/schemas` exporte déjà ses limites partagées par `@tandem/schemas/limits` (`NOTION_MAX_LENGTH`, `MAX_PLAN_DAYS`).

## Options

| Critère | A. Statu quo | B. Suffixes techniques (`.component.ts`, `.service.ts`) + dossiers par rôle | **C. Un dossier par composant, suffixes de rôle fermés, principes de l'ADR-0015 appliqués au front** | D. C, mais un dossier par composant partout |
|---|---|---|---|---|
| Fichiers d'un composant regroupés | Non | Oui, mais `form/` ou `list/` ne contient qu'un composant | Oui | Oui |
| Rôle lisible dans le nom | À moitié | Oui, mais technique : une page et un sous-composant sont tous deux `.component.ts` | Oui, et métier : `*-page.ts` donne les écrans des routes | Comme C |
| Doublons, valeurs recopiées | Restent | Restent | Une seule source par valeur, comme dans le back | Comme C |
| Conforme au guide Angular actuel | Oui | Non (guide et générateurs à contredire) | Oui | Oui |
| Dossiers d'un ou deux fichiers | — | Oui | Non | Oui (`home/home-page/`, `rule-checklist/`) |
| Coût, risque | Nul | Tous les fichiers et toutes les classes renommés | 14 incréments, sans changement de comportement ; quelques lignes du back pour les limites | C + 9 dossiers de plus |
| Explication au jury | — | « Pourquoi le style d'avant Angular 20 ? » | « Mêmes règles des deux côtés : rangement par fonctionnalité, vocabulaire fermé, une valeur à un seul endroit » | « Pourquoi un dossier pour un seul fichier ? » |

## Décision

**Le front suit les principes de l'[ADR-0015](0015-structure-du-back.md) : une raison de changer par fichier, Compose Method, une seule source par valeur, les verbes du glossaire ; un composant qui a son propre `.html` a son dossier, à son nom, sauf s'il est le seul composant de sa fonctionnalité ; les fichiers n'ont pas de suffixe technique mais cinq rôles prennent un suffixe fermé (`-page`, `-dialog`, `-api`, `-model`, `-labels`) ; une limite partagée avec le back vient de `@tandem/schemas/limits` ; ce qui sert à toutes les générations vit dans `generations/` ; la refacto ne change aucun comportement.**

## Justification

1. **Regrouper les fichiers d'un composant répond à la première gêne.** On ouvre `group-list-page/` et on a tout l'écran : sa classe, son template, son style, son test.
2. **Un dossier au nom du composant, pas au nom d'un rôle.** Un dossier `form/` ne contiendrait qu'un composant et ne dirait pas lequel. C'est la règle de l'ADR-0015 : le nom compte pour la recherche de fichier, les onglets de l'éditeur et les imports, pas seulement pour l'arborescence.
3. **Un critère vérifiable plutôt que « les fonctionnalités assez grosses ».** « A son propre `.html` » et « seul composant de sa fonctionnalité » se vérifient d'un coup d'œil en relecture. Un composant écrit dans un seul fichier n'a qu'un `.ts` et son test : un dossier n'apporterait rien. Le seul composant d'une fonctionnalité a déjà son dossier : celui de la fonctionnalité.
4. **Pas de suffixe technique : on suit le guide actuel.** Les suffixes `.component.ts` et `.service.ts` obligeraient à configurer les générateurs contre leur réglage par défaut et à renommer toutes les classes. Surtout, ils ne répondent pas à la question la plus fréquente, « quel composant sert cette route ? », puisque la page et ses sous-composants porteraient le même suffixe.
5. **Un suffixe fermé seulement là où le rôle change la façon de lire le fichier.** Une page est chargée par une route ; une boîte de dialogue est ouverte par `MatDialog` ; un `-api` parle HTTP ; un `-model` est de la logique pure, testée sans DOM ; un `-labels` ne contient que des textes. Pour les autres fichiers, le nom de ce qu'ils affichent ou calculent en dit plus qu'un suffixe choisi dans une longue liste.
6. **`-model` garde le sens qu'il a déjà dans le front.** Il désigne la logique pure d'un formulaire : son état, ses règles et sa conversion vers `packages/schemas`. Les interfaces d'échange viennent de `packages/schemas` : le front n'a pas de fichiers d'interfaces à suffixer. La section « Tandem » du skill prime sur sa fiche de nommage.
7. **Une limite partagée a une seule source (D1).** Le back et le front doivent dire la même chose au formateur. `@tandem/schemas/limits` existe déjà pour ça (`NOTION_MAX_LENGTH`) : on y met le titre, la taille et le nombre de pages d'un PDF, et la fenêtre du quota. Les valeurs ne changent pas, ni les décisions de l'[ADR-0005](0005-ingestion-documents-pdf.md) et de l'[ADR-0014](0014-quota-generations-par-formateur.md) : seul leur endroit change. Retirer les chiffres des messages aurait été plus simple, mais le formateur perdrait une information utile.
8. **Un seul vocabulaire dans le monorepo (D2).** La table des verbes de l'ADR-0015 s'étend au front, avec un ajout : `to…` / `from…` pour une conversion, motif déjà employé des deux côtés (`toTeachingMethodRequest`, `toGenerationOverview`). Le jury lit `updateSolutionStatus` dans le front et `update-solution-status.ts` dans le back : c'est la même opération, et le nom le dit.
9. **Ce qui sert à toutes les générations vit dans `generations/` (D3).** C'est le principe du dossier `generation/` du back et de `rule-checklist.ts`. Aujourd'hui, le plan de cours dépend de `teaching-method/` pour des messages qui sont d'abord les siens. `shared/` est écarté : ces fichiers dépendent du concept de génération.
10. **Le formateur courant a son `-api` (D4).** `GET /trainers/me` est appelé par deux fichiers, et deux fois sur l'écran de demande. Un `session/trainer-api.ts` supprime le doublon, et l'exception de `TrainingSelect` disparaît.
11. **La session garde son vocabulaire (D5).** `open`, `close`, `restore` disent ce que fait le formateur ; `create` ou `delete` une session seraient moins clairs. C'est une exemption écrite, pas un oubli.
12. **« Supports de cours » reste le libellé des documents importés (D6, abandonné par la [révision du 2026-12-15](#révision-du-2026-12-15--libellé-des-documents-importés)).** Le choix est voulu depuis l'ADR-0005 : pour le formateur, un PDF importé est un support. Le glossaire le note pour que le code garde `ReferenceDocument`.
13. **Un test seulement pour un `-api` qui construit sa requête (D7).** Les autres ne font que transmettre au client HTTP : un test répéterait le code. `ReferenceDocumentApi.import` construit un `FormData` : là, un test apprend quelque chose.
14. **Aucun changement de comportement.** Comme pour le back : une refacto qui corrige en même temps ne peut plus être relue.

## Conséquences

**Positives**

- Un écran se lit dans un seul dossier, et `*-page.ts` liste les écrans.
- Le nom d'un fichier dit son rôle, et ses méthodes emploient les mêmes verbes que le back.
- Une valeur partagée avec le back, un libellé ou une route HTTP n'est écrit qu'une fois.
- `new-request` redevient lisible : une page qui compose un modèle testé et des sous-composants.
- Le front suit le guide Angular et les réglages par défaut du CLI.

**Négatives et risques**

- Beaucoup d'imports changent ; les liens de `docs/notions/preremplissage-par-persona.md` aussi.
- Une vingtaine de classes, méthodes et sélecteurs changent de nom : les tests qui les citent doivent suivre.
- Les limites partagées touchent le back (contrôleur des documents, `document-extraction.ts`, `generation-lock.ts`) : un incrément à part, relu avec l'audit de sécurité.
- Le critère « seul composant de sa fonctionnalité » oblige à déplacer un composant dans un dossier quand un deuxième arrive à côté de lui.

## Règles d'implémentation

### Découpage

- Chaque fichier a une responsabilité qu'on peut dire en une phrase sans « et » (ADR-0015).
- Un composant affiche et réagit. Les règles, conversions et textes calculés vont dans un `-model` ou dans un fichier nommé par ce qu'il calcule, avec son test.
- Une méthode publique longue, ou un constructeur qui fait plusieurs choses, devient un sommaire de méthodes privées (Compose Method).
- Au-delà de 150 lignes (`.ts` ou `.html`, tests à part), la relecture vérifie que le fichier n'a qu'une raison de changer. C'est un signal, pas une règle ESLint.
- Pas de nouvelle dépendance.

### Rangement

```
apps/web/src/app/
  app.ts, app.config.ts, app.routes.ts, …   inchangés
  generations/
    generation-page/            generation-page.ts .html .scss .spec.ts
    generation-review/
    generation-api.ts
    generation-labels.ts        nouveau : libellés et descriptions de GenerationKind
    generation-facts.ts         nouveau : textes et mise à jour d'un corrigé, sortis de generation-page
    remaining-error-message.ts  ex teaching-method/ (D3)
    source-label.ts             nouveau : sourceLabel, sorti de teaching-method-preview (D3)
    rule-checklist.ts           template dans le .ts : reste à plat
  learner-groups/
    group-list-page/            ex group-list
    new-group-page/             ex group-profile-form
    group-profile-page/
    group-profile-sections/
    group-profile-labels.ts, group-profile-model.ts, group-profile-summary.ts, learner-group-api.ts
  lesson-plan/
    lesson-plan-editor/
    lesson-plan-preview/
    lesson-plan-api.ts, lesson-plan-edit-model.ts
    lesson-plan-labels.ts            nouveau : libellés et icônes des blocs
    lesson-plan-checked-rules.ts     nouveau : lessonPlanRules, sorti de l'aperçu
  reference-documents/
    reference-document-list-page/     ex reference-document-list
    reference-document-import-page/   ex reference-document-import
    delete-document-dialog/
    page-list.ts, reference-document-api.ts, reference-document-labels.ts
  requests/
    new-request-page/                 la page, qui garde l'enchaînement des étapes
    new-request-summary/              nouveau : le récapitulatif
    generation-progress/              nouveau : les phases « génération » et « échec »
    new-request-model.ts
  teaching-method/
    teaching-method-preview.ts …, teaching-method-api.ts, code-spans.ts
    teaching-method-checked-rules.ts  nouveau : TEACHING_METHOD_RULES, EXERCISE_RULES
  session/              + trainer-api.ts (D4)
  home/, preferences/, trainer-selection/   un seul composant : restent à plat
  shell/                inchangé
  shared/               à plat, + integer.ts
```

- Un composant qui a son propre `.html` a son dossier, au nom de son fichier, sauf s'il est le seul composant de sa fonctionnalité. Un composant écrit dans un seul fichier reste à plat.
- Les services, modèles, libellés et fonctions restent à la racine de leur fonctionnalité. Pas de `components/`, `services/`, `models/`, `utils.ts`, `helpers.ts`, ni de dossier au nom d'un rôle (`list/`, `form/`).
- Un fichier utilisé par une seule fonctionnalité va dans son dossier. Un fichier utilisé par plusieurs générations va dans `generations/`. `shared/` ne contient que ce qui ne dépend d'aucune fonctionnalité. `session/` (le formateur connecté) n'est pas une fonctionnalité mais le socle de toutes : `shared/` peut en dépendre, comme `TrainingSelect` lit `TrainerApi`.
- Un composant n'exporte que sa classe : une constante ou une fonction importée ailleurs sort du composant.
- Les tests suivent leur fichier, dans le même dossier, et s'appellent `.spec.ts`.
- Les noms des sous-composants (`new-request-summary`, `generation-progress`) et des fichiers nouveaux peuvent être ajustés en relecture d'incrément, s'ils suivent les règles de nommage ci-dessous.

### Suffixes et noms

| Rôle | Suffixe | Règle |
|---|---|---|
| Écran d'une route | `-page` | Composant chargé par une route de `app.routes.ts` qui n'a pas d'enfants. `Shell`, qui porte le `<router-outlet>` des pages, n'en est pas un |
| Boîte de dialogue | `-dialog` | Composant ouvert par `MatDialog` |
| Service HTTP | `-api` | Service dont le rôle est d'appeler l'API REST. `TrainerSession` (état de la session) appelle aussi `HttpClient`, mais ce n'est pas son rôle principal : il garde son nom |
| Logique d'un formulaire | `-model` | Fonctions pures et types : état du formulaire, règles, conversion vers `packages/schemas` ; testé sans DOM |
| Libellés | `-labels` | Textes français des valeurs fermées, rien d'autre (pas de type) |
| Autre composant | ce qu'il affiche | `-preview`, `-editor`, `-review`, `-sections`, `-summary`, `-progress`… |
| Autre fichier | ce qu'il calcule | `durations.ts`, `source-label.ts`, `lesson-plan-checked-rules.ts` |

- Pas de `.component.ts`, `.service.ts`, ni de suffixe `Component` ou `Service` dans les classes.
- La classe, le type ou la fonction principale reprend le nom du fichier : `group-list-page.ts` → `GroupListPage` ; `lesson-plan-edit-model.ts` → `LessonPlanEditModel`, `toLessonPlanEditModel`. Le sélecteur aussi : `app-group-list-page`. Seule exception : `App` garde `app-root`.
- Les concepts métier gardent leur nom du glossaire jusque dans les entrées des composants : `teachingMethod`, pas `card`.
- Une variable ne porte qu'un sens : `currentGroup` (groupe affiché) et `createdGroup` (groupe créé), pas `saved` pour les deux. `GenerationRow` plutôt que `Row`.
- Un état d'erreur dérivé est un `computed` partout (`loadError`), pas une méthode appelée dans le template.

### Renommages en `-page`

| Avant | Après |
|---|---|
| `home/home.ts`, `Home` | `home/home-page.ts`, `HomePage` |
| `requests/new-request.ts`, `NewRequest` | `requests/new-request-page/new-request-page.ts`, `NewRequestPage` |
| `preferences/trainer-preferences.ts`, `TrainerPreferences` | `preferences/trainer-preferences-page.ts`, `TrainerPreferencesPage` |
| `trainer-selection/trainer-selection.ts`, `TrainerSelection` | `trainer-selection/trainer-selection-page.ts`, `TrainerSelectionPage` |
| `learner-groups/group-list.ts`, `GroupList` | `learner-groups/group-list-page/group-list-page.ts`, `GroupListPage` |
| `learner-groups/group-profile-form.ts`, `GroupProfileForm` | `learner-groups/new-group-page/new-group-page.ts`, `NewGroupPage` |
| `reference-documents/reference-document-list.ts`, `ReferenceDocumentList` | `reference-documents/reference-document-list-page/…`, `ReferenceDocumentListPage` |
| `reference-documents/reference-document-import.ts`, `ReferenceDocumentImport` | `reference-documents/reference-document-import-page/…`, `ReferenceDocumentImportPage` |

Le `.html`, le `.scss` et le `.spec.ts` suivent leur `.ts`. Le titre des `describe` suit le nom de la classe.

### Verbes (D2, D5)

La table « Verbes » du glossaire (ADR-0015) vaut pour le front : méthodes des `-api`, fonctions des `-model` et méthodes des composants. Ajouts pour tout le monorepo :

| Opération | Verbe | Règle |
|---|---|---|
| Conversion | `to…`, `from…` | Fonction pure d'une forme vers une autre (`toTeachingMethodRequest`, `fromLearnerGroup`) |
| Session du formateur | `open`, `close`, `restore` | Réservés à `TrainerSession` |

- Le verbe d'un `-api` est celui du cas d'usage du back, suivi du nom du glossaire : `updateSolutionStatus` ↔ `update-solution-status.ts`. Les méthodes `list`, `get`, `create`, `delete` d'un `-api` restent nues : le nom est porté par la classe, comme dans les contrôleurs du back.
- Gestionnaires d'événements du template : un verbe à l'impératif pour une action du formateur (`generate()`, `cancel()`, `chooseFile()`) ; un participe passé pour la réponse à la sortie d'un enfant (`approved($event)`, `planEdited($event)`). Les sorties sont au participe passé (`approved`, `cancelled`, `solutionStatusChanged`).
- Les verbes des bibliothèques ne changent pas (`signal.set`, `HttpClient.get`, `MatDialog.open`, `ngOnInit`).

| Avant | Après |
|---|---|
| `GenerationApi.setSolutionStatus` | `updateSolutionStatus` |
| `LearnerGroupApi.personas` | `listGroupPersonas` |
| `LearnerGroupApi.competencies` | `listCompetencies` |
| `PreferencesApi.me` | `TrainerApi.getTrainer` (D4) |
| `PreferencesApi.methods` | `listTeachingMethods` |
| `PreferencesApi.update` | `updatePreferences` |
| `TeachingMethodApi.myGroups` | supprimé, remplacé par `LearnerGroupApi.list` |
| `ReferenceDocumentApi.citations` | `listCitations` |
| `TrainerSession.fetchCurrent` (privée) | `getCurrentTrainer` |
| `save()` de `group-profile-page`, `trainer-preferences`, `lesson-plan-editor` | `updateGroupProfile()`, `updatePreferences()`, `updateLessonPlan()` |
| `send()`, `another()` de `reference-document-import` | `importDocument()`, `startAnotherImport()` |
| `open(row)` de `home`, `restorePreferences()` et `send()` de `new-request` | `showGeneration(row)`, `usePreferences()`, `createGeneration()` (`open`, `restore` réservés à `TrainerSession`) |
| `checkSolution()` de `teaching-method-preview` | `updateSolutionStatus()` |
| `DiagramRenderer.load()` (privée) | `getMermaid()` |
| sortie `solutionStatusChange`, gestionnaire `setSolutionStatus($event)` | `solutionStatusChanged`, `solutionStatusChanged($event)` |

### Une seule source par valeur

| Valeur | Source unique | Emploi dans le front |
|---|---|---|
| Durée maximale d'une journée (600 min) | `MAX_DAY_LENGTH_MIN` (`packages/schemas`) | Le message de `new-request` l'interpole, comme `trainer-preferences` |
| Titre d'un PDF (200 caractères) | `REFERENCE_DOCUMENT_TITLE_MAX_LENGTH`, nouveau dans `@tandem/schemas/limits` | Validateur de l'import ; le contrôleur du back l'emploie aussi |
| Taille et pages d'un PDF (20 Mo, 200) | `REFERENCE_DOCUMENT_MAX_BYTES`, `REFERENCE_DOCUMENT_MAX_PAGES`, nouveaux dans `@tandem/schemas/limits` | Messages de `api-error-message.ts` interpolés ; `DOCUMENT_LIMITS` du back les importe |
| Fenêtre du quota (une heure) | `QUOTA_WINDOW_MS`, déplacé dans `@tandem/schemas/limits` | Le message garde « en une heure » ; un test de `api-error-message.spec.ts` vérifie que `QUOTA_WINDOW_MS` vaut une heure, pour que le message ne se périme pas en silence |
| Niveaux des exercices (0 à 3) | `ExerciseLevelSchema` | Les textes de `new-request` et de l'aperçu sont calculés à partir du schéma |
| Format d'un jour | `shared/dates.ts`, qui exporte `formatDay` | `home` et `generation-page` l'appellent au lieu de recopier `'dd/MM/yyyy'` |
| Durée du snack-bar (5 s) | `MAT_SNACK_BAR_DEFAULT_OPTIONS`, une fois dans `app.config.ts` *(dans `Shell` depuis le 2026-12-15, voir [Révision du 2026-12-15 : budget du premier téléchargement](#révision-du-2026-12-15--budget-du-premier-téléchargement))* | Les quatre `{ duration: 5000 }` disparaissent |
| Défauts du front (séance de 30 min, groupe de 12) | Une constante nommée dans leur `-model` | — |

- Les types d'échange se dérivent de `packages/schemas`, jamais recopiés : `LevelCounts`, `RequestKind = Exclude<GenerationKind, 'COURSE_MATERIAL'>`, `MethodChoice = MethodComfortLevel | 'EXCLUDED'` (déplacé dans `preferences-model.ts`).
- Un commentaire cite le nom d'une constante, jamais sa valeur (« up to `MAX_CORRECTIONS` corrections »).
- Une route HTTP n'est appelée que par un seul `-api` : `GET /learner-groups` par `LearnerGroupApi`, `GET /trainers/me` par `TrainerApi` (D4).
- Les libellés d'une valeur fermée n'existent qu'une fois : `generation-labels.ts` remplace les trois copies de `GenerationKind` et les deux descriptions des types de demande. Les titres des onglets de l'accueil (« Fiches méthode », « Plans de cours ») sont un autre texte, au pluriel : ils restent dans `home-page.ts`.
- Les fonctions communes sans fonctionnalité vont dans `shared/` : `integer.ts` (règle `integer(path)` d'un formulaire à signaux, écrite comme `required` ou `min`), `formatDay`, et un message « introuvable » passé à `apiErrorMessage`. La phrase qui présente un groupe (`groupLabel`) va dans `learner-groups/group-profile-summary.ts`.
- Les identifiants mis dans une URL passent par `encodeURIComponent` dans tous les `-api`, comme dans `generation-api.ts`.

### Tests

- Chaque `-model` et chaque fichier de fonctions pures nouveau a son test à côté.
- Un `-api` n'a de test que s'il construit sa requête (D7) : `ReferenceDocumentApi.import` (`FormData`), avec `HttpTestingController`.

### Non-régression

- Après chaque incrément : `npm run typecheck`, `npm run lint`, `npm test`, `npm run build -w apps/web`. Référence au 15/12/2026 : 141 tests verts dans `apps/web` (26 fichiers).
- Un test existant ne change que par ses imports, les noms renommés, les sélecteurs et ses fournisseurs (`LearnerGroupApi` au lieu de `TeachingMethodApi.myGroups`, `TrainerApi`). S'il faut changer une assertion, ce n'est plus une refacto : on s'arrête et on en parle. Les tests ajoutés pour les fonctions extraites ne comptent pas comme des changements.
- Les chemins des routes, leurs titres, le chargement à la demande (`loadComponent`) et les textes affichés ne changent pas. Seule exception : l'accueil et la demande décrivaient le plan de cours par deux phrases différentes ; l'unique description garde celle de la demande (« Un plan sur une ou plusieurs journées, vérifié par les règles métier. »).
- L'incrément des limites partagées garde les valeurs exactes et les codes d'erreur de l'API (ADR-0005, ADR-0014) ; le contrôle du titre reste dans le pipe Zod du contrôleur.

### Ordre des incréments

1. Déplacements : `git mv` seul (dossiers de composants, `remaining-error-message.ts` vers `generations/`), puis les imports, `app.routes.ts` et les liens de `docs/notions/`.
2. Renommages en `-page` : fichiers, classes, sélecteurs, routes et tests.
3. Libellés : `generation-labels.ts`, `lesson-plan-labels.ts`, `reference-document-labels.ts`, `MethodChoice` dans `preferences-model.ts`.
4. Noms et types : types dérivés de `packages/schemas`, `LessonPlanEditModel`, `teachingMethod`, `currentGroup` / `createdGroup`, `GenerationRow`, `loadError` en `computed`.
5. Valeurs du front : `MAX_DAY_LENGTH_MIN`, niveaux calculés, `formatDay`, snack-bar, défauts nommés, commentaires.
6. Limites partagées (D1) : `@tandem/schemas/limits`, le back et le front.
7. Fonctions communes : `shared/integer.ts`, message « introuvable », `groupLabel`, avec leurs tests.
8. HTTP : `TrainerApi` (D4), suppression de `myGroups`, `encodeURIComponent`, test de `ReferenceDocumentApi.import` (D7).
9. Fonctions pures sorties des composants : `*-checked-rules.ts`, `source-label.ts`, `sectionRules` vers `group-profile-model.ts`, `generation-facts.ts`, préremplissage (`prefillFor`) vers `group-profile-model.ts`, avec leurs tests.
10. `new-request`, partie 1 : règles et textes du récapitulatif dans `new-request-model.ts` (avec tests), groupes en `rxResource`, constructeur en Compose Method.
11. `new-request`, partie 2 : `new-request-summary` et `generation-progress` ; la page passe dans son dossier.
12. Compose Method : `home.tabs` (`toRows`, `sortRows`, sans cast de la colonne de tri), `sectionProblems`, `goToAdjustStep`.
13. Verbes (D2) : renommages de la table ci-dessus, sorties et gestionnaires.
14. Règles : `.claude/rules/angular.md` et section « Tandem » du skill `angular-developer` (renvoi à cet ADR, sens de `-model`) ; `.claude/rules/testing.md` (`.spec.ts` dans le front) ; `.claude/rules/glossary.md` (verbes pour tout le monorepo, `to…` / `from…`, exemption de la session, « Supports de cours » à l'écran pour `ReferenceDocument`).

On déplace avant d'extraire, pour ne pas toucher deux fois aux mêmes imports. Chaque incrément est relu avant le suivant, sur la seule branche `refactor/front-structure`, un commit par incrément, ADR compris. Les agents `code-reviewer` et `security-auditor` relisent le diff à la fin, l'incrément 6 en priorité.

### Hors périmètre

- Les trois règles « non vide une fois les espaces retirés », qui renvoient trois codes différents (`tooShort`, `required`, `blank`) : les unifier changerait des codes d'erreur.
- La comparaison « inchangé ? » par `JSON.stringify`, écrite quatre fois : une ligne, sans règle métier.
- `sumOf`, présent dans le front et dans `packages/schemas` avec deux signatures.
- Le format du groupe sur l'accueil (« CODE · fin le … »), qui reste différent de `groupLabel` : c'est un choix d'affichage.
- La forme des booléens (`is…` / `has…`) pour les signaux d'état : aucune règle du projet ne la demande.
- Les tests des autres `-api`, de `shared/plan-duration-rules.ts` et de `page-list.ts`, couverts par les tests des composants.

## Révision du 2026-12-15 : libellé des documents importés

### Contexte

La revue complète du projet (`/review-projet`, 2026-12-15) relève que « support de cours » nomme à l'écran trois choses : les PDF importés (menu et page, D6), le type de génération « Support de cours » (accueil, demande) et les supports indexés de `data/` (`CourseMaterial`, « les supports de cours sont inaccessibles »). Un formateur qui importe un PDF depuis « Supports de cours », puis demande un « Support de cours », mélange l'entrée et la sortie. Le glossaire veut un nom par concept.

### Décision

Les PDF importés s'affichent **« Documents de référence »**, comme dans le code (`ReferenceDocument`) : menu, titre de la page et JSDoc. « Support de cours » reste le nom de ce que Tandem génère (et des supports indexés, que le formateur ne gère pas en V1). D6 est abandonné.

### Options écartées

| Option | Raison |
|---|---|
| Garder « Supports de cours » (D6) | Un mot pour l'entrée et pour la sortie de la même génération |
| « Documentation importée » | Plus parlant, mais un troisième nom, différent du code, à retenir |
| Renommer la génération (« Support généré ») | Le formateur demande un support de cours : c'est le bon mot pour ce qu'il obtient |

### Conséquences

- Le libellé suit le code : une question de moins à la soutenance.
- « Document de référence » est un peu plus formel que « support » pour un formateur ; la page dit toujours ce qu'on y importe (« Importer un PDF »).

## Révision du 2026-12-15 : budget du premier téléchargement

### Contexte

La revue complète du projet relève que le build dépasse le budget du premier téléchargement (`angular.json`, avertissement à 500 kB) : 517,66 kB. Les statistiques du build (`--stats-json`) montrent dans `main` la carte et les boutons de Material, que seule la page de choix du formateur utilise, et le code du snack-bar (`snack-bar`, `overlay`), tiré par `MAT_SNACK_BAR_DEFAULT_OPTIONS` dans `app.config.ts`.

### Décision

- La page de choix du formateur est chargée à la demande (`loadComponent`), comme le `Shell`.
- La durée du snack-bar (5 s) passe de `app.config.ts` aux `providers` du `Shell`, à côté de `MAT_FORM_FIELD_DEFAULT_OPTIONS`, déplacé là pour la même raison. Le `Shell` fournit aussi son propre `MatSnackBar` : celui de la racine ne verrait pas une option donnée plus bas. Toutes les pages qui affichent une confirmation sont sous le `Shell` ; un test du `Shell` vérifie la durée.

| Étape | Premier téléchargement |
|---|---|
| Avant | 517,66 kB |
| Page de choix chargée à la demande | 499,65 kB |
| Durée du snack-bar dans le `Shell` | **343,69 kB** |

### Options écartées

| Option | Raison |
|---|---|
| Relever le budget | Cache le problème ; le premier écran n'a besoin ni du snack-bar ni du menu |
| La page de choix seule | Passe sous le budget de 0,35 kB : le prochain composant le dépasserait |

### Conséquences

- La règle « le chargement à la demande ne change pas » (non-régression de la refacto) ne vaut plus pour la page de choix du formateur.
- Une page affichée hors du `Shell` qui voudrait un snack-bar devrait fournir sa durée elle-même.

## Liens

- [ADR-0015](0015-structure-du-back.md) — structure du back, dont cet ADR reprend les principes
- [ADR-0005](0005-ingestion-documents-pdf.md) — limites des PDF
- [ADR-0014](0014-quota-generations-par-formateur.md) — fenêtre du quota
- [ADR-0006](0006-parcours-generation.md) — messages des règles écrits par le front
- Guide de style Angular : https://angular.dev/style-guide (lu le 15/12/2026)
- `ng generate component` : https://angular.dev/cli/generate/component (lu le 15/12/2026)
- [Préremplissage par persona](../notions/preremplissage-par-persona.md) — liens à mettre à jour
