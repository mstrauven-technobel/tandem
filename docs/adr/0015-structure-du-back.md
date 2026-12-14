# ADR-0015 — Structure du back : une responsabilité par fichier, rangement par fonctionnalité, verbes fermés

- **Statut :** accepté
- **Date :** 2026-12-14

## Contexte

Le back a grandi incrément par incrément. Mesure du 14/12/2026 sur `apps/api/src` (hors tests et `scripts/`) : 92 fichiers, dont 8 de plus de 150 lignes. Le découpage de départ est bon : un cas d'usage par fichier, un domaine pur, des ports isolés, des prompts à part. Une relecture complète (agent `code-reviewer`) relève pourtant :

- **trois blocs copiés** d'un cas d'usage à l'autre : le contrôle d'accès (formation enseignée, groupe du formateur), l'enregistrement d'une génération, et le verrou avec la traduction des erreurs du LLM dans les deux contrôleurs de génération ;
- **un cas d'usage qui en importe un autre** : `edit-lesson-plan.ts` importe `citedSources` de `create-lesson-plan.ts`, alors que c'est une règle métier ([ADR-0012](0012-plan-de-cours-sources-et-demande.md)) ;
- **deux méthodes `execute` d'environ 90 lignes** qui mêlent plusieurs niveaux d'abstraction (`CreateTeachingMethod`, `ImportReferenceDocument`) ;
- **des constantes liées écrites en double** : « 12 exercices » en dur dans le prompt, `SECTION_LIMIT = 6` recopié de `CONTEXT_LIMITS`, `ALL_LEVELS` recopié du schéma ;
- **des synonymes** pour une même opération : `find` et `read` (lecture), `delete` et `remove` (suppression), `check` et `validate` (vérification), `update`, `edit` et `set` (modification) ;
- **20 fichiers de code à plat** dans `teaching-assistant/application/`, pour trois fonctionnalités différentes ;
- **des noms qui se confondent** à la recherche : `domain/lesson-plan.ts` et `packages/schemas/src/lesson-plan.ts`.

Un audit de sécurité a été fait **avant** cette refacto. Il n'a trouvé aucune faille haute. Ses corrections, qui changeaient le comportement, sont déjà fusionnées ([ADR-0014](0014-quota-generations-par-formateur.md)). Il a aussi listé ce que chaque changement de la refacto ne doit pas casser : ces vérifications sont reprises dans les règles d'implémentation.

Faits vérifiés le 14/12/2026 :

- ESLint 10.16.0 est installé ; sa règle intégrée `max-lines` accepte `skipBlankLines` et `skipComments` : aucune dépendance à ajouter.
- Dans le cycle de vie d'une requête NestJS, les intercepteurs passent **avant** les pipes. Un intercepteur de verrou répondrait donc 429 à une requête invalide qui aurait dû recevoir 400.

## Options

| Critère | A. Statu quo | B. Slices verticales strictes (`features/<fonctionnalité>/<action>/` avec Prompt, Validation, Handler, Dto) | **C. Sous-dossiers par fonctionnalité dans `teaching-assistant/application/`** | D. Option C dans tous les modules |
|---|---|---|---|---|
| Lisibilité par fonctionnalité | Moyenne : 20 fichiers à plat | Forte | Forte là où il y a du volume | Forte, mais des dossiers d'un ou deux fichiers |
| Domaine pur, ports | Gardés | Cassés : les règles partagées (plan, sources, couverture) finissent dans un `shared/` qui recrée `domain/` | Gardés | Gardés |
| Types partagés (`packages/schemas`) | Gardés | Doublés par des DTO locaux | Gardés | Gardés |
| Fichiers vides ou de pure forme | — | Oui : la plupart des actions n'ont pas de prompt | Non | Non |
| Coût, risque | Nul, mais les doublons restent | Tout déplacer, près de la soutenance | ~20 fichiers, leurs tests, les liens de `docs/notions/` | C + les modules simples, pour peu de gain |
| Explication au jury | — | « Pourquoi changer d'architecture en cours de route ? » | « L'hexagone reste, on range par fonctionnalité » | Contredit « pas de couches pour la symétrie » |

## Décision

**Chaque fichier du back n'a qu'une raison de changer et ses méthodes publiques suivent le motif Compose Method ; `teaching-assistant/application/` est rangé en sous-dossiers par fonctionnalité (`generation/`, `teaching-method/`, `lesson-plan/`), chacun avec ses prompts, sans toucher au domaine, aux ports ni à `packages/schemas` ; le code du back n'emploie qu'un vocabulaire fermé de verbes ; les réglages des générations sont regroupés dans `generation-limits.ts` ; la refacto ne change aucun comportement.**

## Justification

1. **« Une raison de changer » est le bon critère, pas le nombre de lignes.** `domain/lesson-plan.ts` fait 309 lignes mais ne change que si les règles du plan changent : on le garde entier. `create-teaching-method.ts` fait 193 lignes et a quatre raisons de changer : on le découpe.
2. **Compose Method se lit comme un sommaire.** La méthode publique dit *quoi* en quelques lignes ; les méthodes privées bien nommées disent *comment*. C'est facile à expliquer au jury, et le domaine le fait déjà (`checkLessonPlan`, alors appelé `validateLessonPlan`).
3. **L'option C apporte la lecture par fonctionnalité sans casser l'hexagone.** Les règles métier sont partagées entre plusieurs actions (le plan est créé, retouché, validé) : elles restent dans `domain/`. Ce dossier ne s'appelle pas `shared/` : son nom dit ce qu'il contient (des règles métier pures, testées sans base ni LLM), pas qui l'utilise. `lesson-plan-edit.ts` ne sert qu'à la retouche, mais c'est une règle métier ; à l'inverse, un verrou partagé n'en est pas une. Un `shared/` deviendrait un fourre-tout et ferait perdre la règle « zéro dépendance » de `domain.md`. Les modules NestJS regroupent déjà le code par contexte métier ; les sous-dossiers ne servent que là où un module mélange plusieurs fonctionnalités.
4. **Le prompt vit avec sa fonctionnalité.** Une fiche méthode se comprend avec son prompt, sa fonction `build*Prompt` et sa génération côte à côte. C'est la seule idée de l'option B qu'on reprend : le suffixe `.prompt.ts` garde tous les prompts faciles à trouver d'un coup.
5. **Pas d'option C dans `course-materials` ni dans les modules simples.** Dans `course-materials`, une fois les 2 ports laissés à la racine, il resterait un seul sous-dossier de 4 fichiers. Les modules simples tiennent en 2 ou 3 fichiers.
6. **Un vocabulaire fermé, mais avec le nom.** Un même verbe pour une même opération : on l'apprend une fois. Le dossier aide la personne qui lit l'arborescence, mais pas la recherche de fichier, les onglets de l'éditeur, les traces d'erreur ni les imports : d'où « verbe + nom du glossaire », jamais `delete.ts` seul.
7. **Les verbes métier ne sont pas des synonymes de `create`.** `build` (prompt, fonction pure), `generate` (appel au LLM avec correction), `import` et `index` (deux étapes de l'[ADR-0005](0005-ingestion-documents-pdf.md)), `approve` (validation du formateur, [ADR-0006](0006-parcours-generation.md)) disent ce qui se passe. Les fondre dans `create` cacherait où part l'appel payant.
8. **`get` plutôt que `find`.** Plus simple à expliquer, et il va avec `list`. Il renvoie toujours `null` si l'élément est absent, alors que le code mélange aujourd'hui `null` et `undefined`.
9. **Une fonction pour le verrou, pas un intercepteur.** L'intercepteur changerait l'ordre des contrôles (429 avant 400). Une fonction appelée dans le contrôleur supprime le doublon et garde l'ordre actuel : le pipe Zod a déjà tourné.
10. **Les réglages par catégorie, pas un `constants.ts` global.** Un fichier global aurait plusieurs raisons de changer et serait importé par tous les modules. Seuls les réglages ajustés après les évaluations sont regroupés ; une valeur décidée dans un ADR reste à côté de sa règle et de ses tests.
11. **Aucun changement de comportement.** Une refacto qui corrige en même temps ne peut plus être relue : on ne sait plus si un test a changé parce que le code est meilleur ou parce qu'il est cassé. Les corrections passent avant (ADR-0014) ou après, dans leur propre incrément.

## Conséquences

**Positives**

- Une fonctionnalité de `teaching-assistant` se lit dans un seul dossier.
- Les trois blocs copiés disparaissent : une règle de sécurité (A01, LLM10) n'existe plus qu'à un endroit.
- Le vocabulaire est le même partout : une recherche sur `delete` ou `get` trouve toutes les opérations de ce type.
- Les constantes liées ne peuvent plus diverger.

**Négatives et risques**

- **Beaucoup de fichiers déplacés** : `git blame` doit suivre les renommages (`git log --follow`). On fait un `git mv` par fichier, sans modifier son contenu dans le même commit.
- **Une vingtaine de liens de `docs/notions/`** pointent vers `apps/api/src/...` : ils sont mis à jour dans l'incrément des déplacements.
- **Un contrôle factorisé qui se trompe se trompe partout.** C'est le risque principal pour A01 ; les vérifications de l'audit, reprises plus bas, et les tests existants le couvrent.
- **`max-lines` en avertissement pouvait pousser à découper pour rien.** La règle a été retirée (révision ci-dessous) : les 150 lignes restent un signal regardé en relecture.
- La forme des modules hexagonaux décrite dans `architecture.md` change : la règle est mise à jour avec cet ADR.
- La règle `llm.md` se chargeait pour le dossier `prompts/` : elle se charge désormais pour les fichiers `*.prompt.ts`. Un prompt écrit dans un fichier sans ce suffixe ne déclencherait pas la règle, d'où l'obligation du suffixe.

## Règles d'implémentation

### Découpage

- Chaque fichier a une responsabilité qu'on peut dire en une phrase sans « et ». S'il en faut un, on liste les raisons de changer et on découpe.
- Une méthode publique longue devient un sommaire : une suite d'appels à des méthodes privées au même niveau d'abstraction. Les méthodes privées sont placées après les méthodes publiques, dans l'ordre où le sommaire les appelle.
- Pas de règle ESLint sur la longueur des fichiers : au-delà de 150 lignes de code, la relecture vérifie que le fichier n'a toujours qu'une raison de changer (révision du 14/12/2026).
- Pas de couches ajoutées dans les modules simples (`learner-groups`, `trainers`, `competencies`, `identity`) : ils restent en `controller` + `service`.
- Pas de nouveau port, pas de nouvelle dépendance, pas de DTO local qui recopie `packages/schemas`.

### Rangement (option C)

```
teaching-assistant/
  domain/                        inchangé, sauf deux renommages
    lesson-plan-rules.ts         ex lesson-plan.ts (+ lessonPlanCitedSources)
    teaching-method-rules.ts     ex teaching-method-proposal.ts (+ teachingMethodCitedSources)
  application/
    llm-provider.ts              port : reste à la racine
    generation-limits.ts         nouveau
    generation/                  ce qui sert à toutes les générations
      generate-with-corrections.ts, correction.prompt.ts, check-generation-access.ts,
      save-generation.ts, generation-json-columns.ts, citable-excerpt.ts, get-generation.ts,
      generation-overview.ts, list-generations.ts, approve-generation.ts
    teaching-method/
      create-teaching-method.ts, generate-teaching-method.ts, teaching-method.prompt.ts,
      build-teaching-method-prompt.ts, update-solution-status.ts
    lesson-plan/
      create-lesson-plan.ts, generate-lesson-plan.ts, lesson-plan.prompt.ts,
      build-lesson-plan-prompt.ts, update-lesson-plan-content.ts, lesson-plan-settings.ts
  presentation/                  + generation-lock.ts expose runWithGenerationLock
  testing/                       + llm-provider.contract.ts (déplacé depuis application/)
```

- Un fichier utilisé par une seule fonctionnalité va dans son dossier ; un fichier utilisé par plusieurs va dans `generation/`.
- Le texte d'un prompt système (`*.prompt.ts`) est placé à côté de sa fonctionnalité, avec la fonction `build*Prompt` qui l'utilise : on lit toute la fiche méthode, ou tout le plan, dans un seul dossier. Le prompt de correction, commun à toutes les générations, va dans `generation/`. Le dossier `prompts/` disparaît. On retrouve tous les prompts en cherchant `*.prompt.ts`, et la règle `.claude/rules/llm.md` s'applique à ce motif plutôt qu'au dossier. `update-solution-status.ts` va dans `teaching-method/` : seule la fiche a des corrigés en V1. Il passera dans `generation/` quand les chapitres de support ([ADR-0010](0010-generation-support-de-cours.md)) en auront aussi.
- Les tests suivent leur fichier dans le même dossier.
- Les déplacements se font dans un incrément à part, avec `git mv` seul, puis les imports et les liens de `docs/notions/`.

### Verbes

| Opération | Verbe | Règle |
|---|---|---|
| Lire un élément | `get` | Renvoie `null` si l'élément est absent, jamais `undefined` |
| Lire plusieurs éléments | `list` | Renvoie un tableau, éventuellement vide |
| Recherche par similarité | `search` | Résultats classés (RAG) |
| Créer | `create` | Cas d'usage complet, enregistrement compris |
| Modifier | `update` | Remplace `edit` et `set` |
| Supprimer | `delete` | Logique ou physique : la JSDoc le dit, avec l'ADR |
| Vérifier | `check` | Renvoie la liste des violations ou un refus, ou lève une erreur du domaine (`checkPdfFile`) ; remplace `validate` |
| Actions métier | `generate`, `build`, `import`, `index`, `approve` | Seulement ceux du glossaire |
| Prédicat | `is…`, `has…`, ou un verbe à la 3e personne (`teaches`, `keepsLessonPlanFrame`) | Renvoie un booléen, sans effet de bord |

- Toujours verbe + nom du glossaire, dans le nom de fichier comme dans le nom de fonction : `delete-reference-document.ts`, `deleteReferenceDocument`.
- `verify` est réservé au métier (corrigé vérifié, `SolutionStatus`) : jamais comme verbe technique.
- Les verbes des bibliothèques ne changent pas (`findMany`, `deleteMany`, `clearTimeout`, `@Get`).
- La règle vaut pour tout nouveau code du back (API, serveur MCP, packages, tools). La refacto ne renomme que `apps/api`.

### Constantes

| Catégorie | Exemple | Place |
|---|---|---|
| 1. Réglage de déploiement | `LLM_MODEL`, `PDF_READER_MAX_HEAP_MB` | `.env` + `config/app-config.ts`, validé par Zod |
| 2. Réglage des générations | `TEACHING_METHOD_MAX_TOKENS`, `LESSON_PLAN_MAX_TOKENS`, `TEACHING_METHOD_CONTEXT_LIMITS` | `teaching-assistant/application/generation-limits.ts` |
| 3. Règle décidée dans un ADR | `MAX_CORRECTIONS`, `ACQUIRED_LEVEL`, `LESSON_PLAN_SECTION_LIMIT` | À côté de la règle et de ses tests, avec l'ADR cité en commentaire |
| 4. Constante technique locale | délais, codes d'erreur, jetons `Symbol` | Dans le seul fichier qui l'utilise, sans `export` inutile |

- Une valeur qui dépend d'une autre l'importe ou la calcule, sans la recopier : `${MAX_EXERCISES}` dans le prompt, `scripts/hostile-evaluation.ts` lit `TEACHING_METHOD_CONTEXT_LIMITS.sections`, les niveaux viennent de `ExerciseLevelSchema`, le nombre de champs du formulaire d'import se calcule à partir de son schéma.
- `isForeignKeyViolation` et `isRecordNotFound` passent dans `packages/db` : ils remplacent les deux copies de `hasPrismaCode`.

### Non-régression

- Après chaque incrément : `npm run typecheck`, `npm run lint`, `npm test`. Référence au 14/12/2026 : 488 tests verts dans `apps/api` au premier incrément, 490 à la fin (deux tests ajoutés pour les sources citées).
- Un test existant ne change que par ses imports et par les noms renommés. S'il faut changer une assertion, ce n'est plus une refacto : on s'arrête et on en parle.
- Les seuls `toBeUndefined()` adaptés sont ceux des méthodes passées à `get` : ils deviennent `toBeNull()`, jamais un test plus faible.

### Vérifications par changement (audit de sécurité du 2026-12-14)

**1. `check-generation-access`**

- Le filtre `trainerId` reste dans la requête elle-même, jamais en contrôle après coup.
- Le groupe vérifié est réutilisé tel quel ; il n'est jamais relu par son seul id.
- Le contrôle du document de référence ne devient pas une option que la fiche pourrait oublier.
- Tous les refus arrivent avant l'appel au MCP et au LLM.

**2. Verrou de génération (`runWithGenerationLock`)**

- Une fonction appelée dans le contrôleur, après le pipe Zod : une requête invalide reçoit toujours 400, même pendant une génération.
- La clé est `trainer.trainerId` de la session, jamais `undefined`.
- Le verrou est rendu dans un `finally`, quelle que soit l'erreur.
- Seuls les deux `POST` de génération l'utilisent, pas `PUT /lesson-plans/:id/content`.
- La règle de comptage de l'[ADR-0014](0014-quota-generations-par-formateur.md) ne change pas : tout est compté, sauf une `HttpException` ou `CourseMaterialsUnavailableError`.
- Le verrou et le quota restent ensemble dans `GenerationLock`.

**3. `saveGeneration`**

- Le `trainerId` vient de la session.
- Les paramètres enregistrés restent une liste blanche, jamais `...request` : le `groupId` n'y entre pas.
- Les sources restent calculées par `sourceRows(cited, provided)`.
- Le `groupId` vient du profil vérifié.
- L'enregistrement reste un seul `create` Prisma imbriqué.

**4. Codes d'erreur**

- Ils restent où ils sont dans cette refacto (voir « Hors périmètre »). Un code déplacé garde la même chaîne, et l'API n'envoie que le code, sans détail.

**5. `get-generation` et `list-generations`**

- Lecture par `findFirst({ where: { id, trainerId } })`, jamais un `findUnique` suivi d'un contrôle.
- On garde `status != REJECTED`, le cas `default: null`, et, dans les citations, le seul nombre des générations des autres formateurs.

**6. `find*` → `get*`, qui renvoient `null`**

- Les appelants testent l'absence avec `?.` ou `!x` : `null` refuse donc comme `undefined`. Ne jamais réécrire un de ces tests en `=== undefined`.
- Le type du port `IdentityProvider` change avec son adaptateur et son faux.

**7. Compose Method sur `ImportReferenceDocument`**

- L'ordre reste : contrôle du PDF → empreinte → déduplication → extraction → nettoyage → contrôle du texte → indexation → enregistrement.
- Un seul `try` entoure l'indexation et l'enregistrement, et c'est la première erreur qui est relancée.
- Aucune compensation n'a lieu avant le retour `ALREADY_INDEXED`.

### Ordre des incréments

1. Constantes : `export` inutiles retirés, valeurs liées, `generation-limits.ts`.
2. Sources dans le domaine (`*CitedSources`) et dans `citable-excerpt.ts`.
3. `save-generation.ts` et `generation-json-columns.ts`.
4. `check-generation-access.ts` et Compose Method sur les deux `Create*`.
5. Compose Method sur `ImportReferenceDocument`.
6. `get-generation.ts` et `list-generations.ts`.
7. Option C : déplacements (`git mv`), prompts compris, imports, liens de `docs/notions/`.
8. Domaine : sommaires, découpage de `checkStoryline` et `checkSources`.
9. `runWithGenerationLock`, `isForeignKeyViolation`, `isRecordNotFound`, Compose Method sur `TrainersService`.
10. Verbes : renommages dans `apps/api`.

L'option C, prévue en dernier, a été avancée au n° 7 le 14/12/2026 : avec 30 fichiers à plat, `application/` devenait difficile à parcourir, et les incréments suivants se relisent ainsi dans la structure finale.

Chaque incrément est relu avant le suivant. Les agents `code-reviewer` et `security-auditor` relisent le diff à la fin de la refacto, avec les vérifications ci-dessus comme liste de contrôle.

### Révision du 14/12/2026 : pas de règle `max-lines`

La règle a été activée à l'incrément 10, puis retirée à la demande du dev. Elle signalait 12 fichiers, dont 5 de la refacto, qui n'ont tous qu'une raison de changer (`lesson-plan-rules.ts` en tête). Des avertissements qu'on décide d'ignorer finissent par ne plus être lus. Le seuil de 150 lignes reste un point de relecture, pas un outil.

### Hors périmètre

- **Codes d'erreur partagés dans `packages/schemas`** : ils changent le contrat entre le front et l'API. Un ADR à part.
- **Points ouverts de l'audit, sans lien avec la structure** : pas de délai (`timeout`) sur le client Anthropic ; en V3, `isCitableDocument` et `activeDocumentTraining` devront filtrer par propriétaire ; les tests partagent le compteur de `GenerationLock`.

## Liens

- [ADR-0005](0005-ingestion-documents-pdf.md) : import, indexation et retrait logique des documents
- [ADR-0006](0006-parcours-generation.md) : parcours de génération, boucle de correction, validation
- [ADR-0007](0007-persistance-modules-hexagonaux.md) : Prisma dans les cas d'usage, sans port
- [ADR-0012](0012-plan-de-cours-sources-et-demande.md) : sources du plan, 12 sections
- [ADR-0014](0014-quota-generations-par-formateur.md) : verrou et quota de générations
- [`.claude/rules/architecture.md`](../../.claude/rules/architecture.md) : forme des modules
- [`.claude/rules/glossary.md`](../../.claude/rules/glossary.md) : noms métier et verbes
- [ESLint, règle `max-lines`](https://eslint.org/docs/latest/rules/max-lines)
- [NestJS, cycle de vie d'une requête](https://docs.nestjs.com/faq/request-lifecycle)
