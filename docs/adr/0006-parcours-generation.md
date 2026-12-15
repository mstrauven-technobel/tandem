# ADR-0006 — Parcours d'une génération : de la demande à l'export

- **Statut :** accepté
- **Date :** 2026-12-04
- **Révision :** 2026-12-04, après relecture du code existant : cache vidé au rejet, trigger « figée » limité au contenu, deux tables de sources, violations stockées sans texte du LLM, `days` (voir [Révision du 2026-12-04](#révision-du-2026-12-04)) ; 2026-12-09, trois types de génération (exercices dans la fiche méthode, capsule remplacée par le support de cours généré), juge LLM hors du parcours de la V1, impression par le navigateur et port `DocumentExporter` reporté en V2 (voir [Révision du 2026-12-09](#révision-du-2026-12-09)) ; 2026-12-11, aperçu rendu par un composant Angular sans état au lieu d'une fonction qui construit du HTML, route de validation et retouche du plan limitée aux textes et aux durées (voir [Révision du 2026-12-11](#révision-du-2026-12-11)) ; 2026-12-13, deux codes de règle d'exercice de plus (voir [Révision du 2026-12-13](#révision-du-2026-12-13)) ; 2026-12-14, aperçu en onglets, impression retirée de la V1, corrigés cochés un à un (voir [Révision du 2026-12-14](#révision-du-2026-12-14)) ; 2026-12-15, exercices sur la notion seule, sans compétence choisie, niveaux 0 à 3 toujours (voir [Révision du 2026-12-15](#révision-du-2026-12-15)) ; 2026-12-15 également, cache, statut `REJECTED` et avis du juge retirés, jamais utilisés (voir [Révision du 2026-12-15 : code mort](#révision-du-2026-12-15--code-mort))

## Contexte

La V1 prévoyait deux générations : la **fiche méthode** et le **plan de cours**, ce dernier avec une boucle évaluateur-optimiseur. Le périmètre décidé le 2026-12-04 en ajoute deux et change la fin du parcours :

| Génération | Contenu |
|---|---|
| Fiche méthode **autonome** | La méthode et la matière adaptée à cette méthode : le document se suffit à lui-même |
| Plan de cours | Inchangé : jours, blocs, fil conducteur, validation déterministe |
| **Capsule** | Contenu reformulé à partir d'un PDF importé ([ADR-0005](0005-ingestion-documents-pdf.md)), adapté au profil s'il existe, standard sinon |
| **Exercices par niveaux** | Exercices pour chaque niveau, plus un bonus ; corrigés à vérifier par le formateur |

Pour toutes : le profil de groupe est optionnel ([ADR-0003, révision](0003-sources-profil-groupe.md)), le formateur **valide** l'aperçu avant tout export, et l'export passe par une sortie choisie (PDF en V1 ; PPTX, Google Drive ou OneDrive en V2).

Le parcours est maquetté dans un workflow n8n (« Tandem : workflow et agent (aperçu V1) »), qui sert de spécification visuelle. L'implémentation reste en NestJS avec le SDK Anthropic ([ADR-0001](0001-choix-sdk-llm.md)).

État du code : `packages/db` contient déjà la table `lesson_plans` (modèle `LessonPlan`), `lesson_plan_sources` et l'enum `GenerationKind { METHOD, LESSON_PLAN }`.

## Options

| Critère | **A. Un parcours commun, paramétré par type** | B. Un parcours par type de génération |
|---|---|---|
| Code | Étapes communes écrites une fois ; seuls le schéma Zod, le prompt et les règles changent par type | Quatre chaînes proches, à maintenir en parallèle |
| Boucle de correction, vérification des sources, juge, aperçu, validation, export | Une seule fois, pour tous | Répétés ou oubliés pour certains types |
| Stockage | Une table `generations`, contenu en JSON selon le type | Une table par type |
| Ajouter un type (V2 : activité soft skills) | Un schéma, un prompt, des règles | Une chaîne complète |
| Explication au jury | Un schéma du parcours, quatre variantes | Quatre schémas |

## Décision

**Toutes les générations suivent un seul parcours, paramétré par `GenerationKind` : contexte, génération en JSON, validation déterministe avec jusqu'à 3 corrections, relecture non bloquante par un juge LLM, aperçu HTML échappé, validation par le formateur, puis export par le port `DocumentExporter` (PDF seul en V1). Elles sont stockées dans une seule table `generations`.**

## Justification

1. **La boucle évaluateur-optimiseur sert à tout.** Une méthode exclue, un niveau d'exercice manquant ou une section de capsule sans source se corrigent comme une durée de plan dépassée. Le dev l'a décidé pour toutes les générations.
2. **Une source inventée doit être corrigée, pas seulement affichée.** La vérification des sources fait partie de la validation, donc de la boucle.
3. **Le déterministe décide, le juge conseille.** Les règles de code donnent toujours le même résultat : elles peuvent bloquer. Le juge est un LLM, donc variable : ses avis aident le formateur à relire, ils ne bloquent jamais.
4. **Le formateur garde le guidon.** Rien n'est exporté sans sa validation. C'est aussi ce qui rend acceptables des corrigés d'exercices produits par un LLM.
5. **Valider une fois, exporter plusieurs fois.** Séparer les deux actions permet d'exporter plus tard, ou vers une autre sortie, sans regénérer.
6. **Un port d'export remplace `PdfRenderer`.** Le remplacement est prévu (PPTX, Drive, OneDrive en V2) : la règle « un port = un remplacement prévu » est respectée.

## Conséquences

**Positives**

- Un seul parcours à tester et à expliquer ; un nouveau type de génération coûte un schéma, un prompt et des règles.
- Les quatre générations ont le même niveau de contrôle : sources vérifiées, juge, validation humaine.
- L'export est remplaçable, comme le LLM et la base vectorielle.

**Négatives et risques**

- **Migration du code existant** : renommage de `lesson_plans` en `generations`, de `lesson_plan_sources` en `generation_sources`, et de `METHOD` en `TEACHING_METHOD`. Les contraintes `CHECK` et le trigger écrits à la main doivent être repris dans la migration (règle de `packages/db`).
- **Coût** : le juge ajoute un appel au LLM par génération, et chaque correction un appel de plus. Limites : 3 corrections au maximum, un seul passage du juge, `max_tokens` borné (LLM10).
- **Le juge lit aussi les extraits non fiables** : il peut être la cible d'une injection. Ses avis sont du texte affiché échappé, sans aucun effet sur le parcours.
- **Le juge peut se tromper** dans les deux sens. Le formateur reste le seul à décider.
- **Un formateur peut valider sans lire.** La validation des corrigés est alors formelle. L'interface rappelle, sur chaque corrigé, qu'il doit être vérifié.

## Le parcours

```mermaid
flowchart TD
    A[Demande du formateur<br/>type, notion, groupe optionnel] --> B[Contexte - code<br/>profils, écarts, supports, méthodes, PDF]
    B --> C[Extraits encadrés<br/>par des balises document]
    C --> D[LLM : génération JSON<br/>schéma Zod selon le type]
    D --> E{Validation déterministe<br/>règles du type + sources}
    E -- violations, moins de 3 corrections --> F[LLM : correction<br/>avec les règles violées]
    F --> E
    E -- valide, ou 3 corrections faites --> G[Juge LLM<br/>avis non bloquants]
    G --> H[Aperçu HTML échappé<br/>violations restantes + avis]
    H --> I{Validation du formateur}
    I -- validée --> J[Génération figée<br/>APPROVED]
    I -- rejetée --> K[REJECTED<br/>rien n'est exporté]
    J --> L[Export par DocumentExporter<br/>V1 : PDF]
```

## Règles d'implémentation

**Types et schémas**

- `GenerationKind` : `TEACHING_METHOD`, `LESSON_PLAN`, `CAPSULE`, `EXERCISES` (la valeur `METHOD` disparaît : un seul nom, aligné sur `teaching_methods`).
- Un schéma Zod de proposition par type dans `packages/schemas`, réunis dans une union discriminée sur `kind`. Le schéma JSON envoyé au LLM est dérivé de ce schéma Zod.
- **Fiche méthode autonome** : déroulé minuté, consignes, matériel, variante, justification **et** `content` (la matière, en sections) ; règles : méthode non exclue par le formateur, durée totale respectée, matière présente.
- **Capsule** : sections avec leurs sources, points clés, public `STANDARD` ou `GROUP_ADAPTED` ; règles : public cohérent avec la présence d'un groupe, chaque section cite au moins une source.
- **Exercices** : chaque exercice a une compétence, un niveau visé `targetLevel` (0 à 3, les niveaux du référentiel : l'exercice s'adresse à un apprenant qui est à ce niveau) ou `bonus: true`, un énoncé et un corrigé. Règles : avec un profil, un exercice au moins pour chaque niveau où le groupe compte des apprenants sur cette compétence ; sans profil, un exercice par niveau de 0 à 3 ; dans tous les cas, au moins un bonus.
- **Statut des corrigés** : `solutionStatus` vaut `TO_VERIFY`, posé **par le code**, jamais par le LLM. Il passe à `VERIFIED` quand le formateur valide la génération.

**Validation et correction**

- Les règles de chaque type sont des fonctions pures du domaine, testées unitairement. Elles renvoient des `GenerationViolation` : un code fermé (`rule`) et une position (jour, section, exercice), sans texte du LLM.
- **Vérification des sources** (règle commune à tous les types) : toute source citée doit faire partie des extraits fournis au LLM, sinon violation `UNKNOWN_SOURCE`.
- Boucle : au plus 3 corrections ; le LLM reçoit la proposition et les règles violées. Après 3 corrections, la génération est montrée avec ses violations restantes : le formateur corrige lui-même.

**Juge LLM**

- Un seul passage, après la boucle, pour tous les types. Il reçoit la génération (échappée) et les extraits (encadrés).
- Sortie structurée : `{ criterion, location, explanation }[]` avec `criterion` fermé : `UNSUPPORTED_CLAIM`, `CONTRADICTS_SOURCE`, `UNCLEAR_LANGUAGE`, `WRONG_AUDIENCE`.
- Non bloquant : si le juge échoue (erreur, délai), l'aperçu s'affiche sans avis, avec une mention.
- Avis affichés à part des violations déterministes, toujours échappés.
- Modèle configurable par variable d'environnement, comme les autres appels ([ADR-0001](0001-choix-sdk-llm.md)).

**Statut, validation et stockage**

- `GenerationStatus` : `PENDING_VALIDATION` (aperçu en attente), `APPROVED` (validée, figée), `REJECTED` (rejetée, jamais exportée).
- Le formateur peut modifier le contenu tant que la génération est `PENDING_VALIDATION`. Le contenu modifié est revalidé par Zod et par les règles déterministes, pas par le LLM.
- Une génération `APPROVED` n'est plus modifiable : un trigger refuse toute mise à jour de son contenu (même principe que les versions de supports).
- Table `generations` (anciennement `lesson_plans`) : colonnes actuelles, plus `status`, `review_notes` (JSON des avis du juge) et `validated_at`. `group_id` et `group_profile_version` peuvent être `null` dès la création (profil optionnel), avec la contrainte `CHECK` existante.
- Table `generation_sources` (anciennement `lesson_plan_sources`) : une source est **soit** une version de support (`material_version_id`), **soit** un document importé (`reference_document_id`, [ADR-0005](0005-ingestion-documents-pdf.md)) ; une contrainte `CHECK` impose exactement l'un des deux.
- Le cache (`cache_key`) ne sert jamais une génération `REJECTED`.

**Rendu et export**

- **Aperçu** : HTML construit par le code à partir du JSON ; tout texte produit par le LLM (ou modifié par le formateur) est échappé.
- **Port `DocumentExporter`** (remplace `PdfRenderer` dans la liste des ports) : chaque adaptateur déclare son format et sa disponibilité ; il prend une génération `APPROVED` et renvoie un fichier. L'interface ne propose que les sorties disponibles. Un faux pour les tests.
- **V1** : un seul adaptateur, `PdfDocumentExporter` (Puppeteer), navigateur réutilisé, **JavaScript désactivé et toute requête réseau bloquée**.
- **V2** : PPTX, Google Drive ou OneDrive selon l'écosystème de Technobel et l'avis du DPO (OAuth par formateur, stockage du jeton). **V3** : sorties filtrées selon l'organisation et la confidentialité des sources.
- Exporter n'est possible que pour une génération `APPROVED`, autant de fois que voulu.

**Glossaire** (à ajouter à `.claude/rules/glossary.md` et au recap)

| Métier (FR) | Code (EN) |
|---|---|
| Génération (enregistrée) | `Generation` |
| Statut d'une génération | `GenerationStatus` |
| Règle violée (toute génération) | `GenerationViolation` (remplace `LessonPlanViolation`) |
| Capsule de cours | `Capsule` |
| Série d'exercices / exercice | `ExerciseSet` / `Exercise` |
| Statut d'un corrigé | `SolutionStatus` |
| Avis du juge | `ReviewNote` |
| Document de référence importé | `ReferenceDocument` |
| Sortie d'export | `DocumentExporter` |

## Révision du 2026-12-04

La décision tient : un parcours commun, une table `generations`, un juge non bloquant, la validation du formateur et l'export par `DocumentExporter`. La relecture du code existant (`packages/db`, `packages/schemas`, `apps/api`) avant le n° 5c a montré cinq règles d'implémentation à préciser ou à changer.

| Point | Avant | Après | Pourquoi |
|---|---|---|---|
| Cache et génération rejetée | « Le cache ne sert jamais une génération `REJECTED` » (règle du code) | Le rejet vide `cache_key` dans la même mise à jour que `status = REJECTED`. Un `CHECK` l'impose en base | L'unicité `(trainer_id, cache_key)` bloquerait toute nouvelle génération avec la même clé. Le mécanisme est celui de la purge d'un groupe |
| Génération validée figée | Un trigger refuse toute mise à jour de son contenu | Le trigger ne porte que sur les colonnes du contenu. `group_id` et `cache_key` restent modifiables, la suppression reste permise | La purge du groupe (`SET NULL`, cache vidé) et « supprimer mon profil » (RGPD) doivent fonctionner sur une génération validée |
| Sources | Une table `generation_sources`, deux colonnes nullables et un `CHECK` « exactement l'une des deux » | Deux tables : `generation_material_sources` et `generation_document_sources` | Chaque clé étrangère devient obligatoire et la clé primaire reste composite. Aucun `CHECK` écrit à la main à reprendre à chaque reconstruction de la table. La page citée d'un PDF a sa colonne |
| Violations | « Un code fermé et une position, sans texte du LLM » | En mémoire : `{ rule, location, message }`. En base (`remaining_errors`) : `{ rule, location }` seulement, avec une position en entiers | Le message aide le LLM à corriger (titre du bloc, durées) mais il contient du texte du LLM. La base ne garde que des codes fermés et des nombres |
| Jours du plan | `LessonPlanProposal.content` (code actuel) | `LessonPlanProposal.days`, comme le recap | Évite `content.content` dans une génération de type plan |

**Options écartées**

| Point | Option écartée | Raison |
|---|---|---|
| Cache | Index unique partiel (`WHERE status <> 'REJECTED'`) | Prisma ne modélise pas les index partiels : une migration générée plus tard risque de le supprimer |
| Génération figée | Trigger sur toute la ligne | La purge du groupe échouerait sur toute génération validée, ou il faudrait une exception dans le trigger |
| Sources | Une table avec `CHECK` (décision d'origine) | Contrainte écrite à la main, invisible pour Prisma, à reprendre à chaque reconstruction de la table |
| Violations | Position en texte libre (`location?: string`, recap d'origine) | Une chaîne peut transporter du texte du LLM jusqu'en base |
| Violations | Aucun message, même pour la boucle | Correction moins précise : le LLM ne saurait plus quel bloc dépasse, ni de combien |

**Règles d'implémentation ajoutées** (elles remplacent les règles correspondantes ci-dessus)

- **Cache** : le passage à `REJECTED` met `cache_key` à `NULL` dans la même requête. Contrainte `generations_rejected_without_cache_check` : `CHECK ("status" <> 'REJECTED' OR "cache_key" IS NULL)`.
- **Trigger `generations_approved_immutable`** : `BEFORE UPDATE OF kind, content, settings, status, remaining_errors, review_notes, validated_at ON generations WHEN OLD.status = 'APPROVED'`, qui lève une erreur. Aucun trigger sur `DELETE`. Le passage de `PENDING_VALIDATION` à `APPROVED` reste permis dans la même requête que la mise à jour des corrigés (`solutionStatus` à `VERIFIED`).
- **Tables de sources** :
  - `generation_material_sources (generation_id, material_version_id)`, clé primaire composite ; `ON DELETE CASCADE` depuis la génération, `RESTRICT` vers la version.
  - `generation_document_sources (generation_id, reference_document_id, page)`, clé primaire composite ; `ON DELETE CASCADE` depuis la génération, `RESTRICT` vers le document. Un document n'est jamais supprimé physiquement, mais retiré ([ADR-0005, révision](0005-ingestion-documents-pdf.md#révision-du-2026-12-04)).
  - Modèles Prisma : `GenerationMaterialSource` et `GenerationDocumentSource`.
- **Violations** :
  - `GenerationViolation` (domaine) : `{ rule, location, message }`. `message` est construit par le code, pour la boucle de correction seulement : il n'est jamais stocké ni renvoyé par l'API.
  - `rule` : union fermée commune à tous les types (les codes actuels du plan, plus `UNKNOWN_SOURCE` et les règles des nouveaux types).
  - `location` : `{ day?, block?, section?, exercise? }`, entiers à partir de 1, objet vide pour une règle qui porte sur toute la génération (`THEORY_TOTAL`). Schéma Zod strict dans `packages/schemas`.
  - `remaining_errors` stocke `{ rule, location }[]`, revalidé par Zod avant chaque écriture et après chaque lecture. L'interface reconstruit le message à partir de `rule` et de `location`, en relisant au besoin un titre dans `content`, toujours échappé.
- **Plan** : `LessonPlanProposal = { storyline, days }`. Complété par l'[ADR-0012](0012-plan-de-cours-sources-et-demande.md) : chaque bloc de théorie cite ses sources.
- **Tests du n° 5c** : le rejet sans clé vidée est refusé ; une génération validée refuse une modification de son contenu mais accepte la purge de son groupe et sa suppression ; une version de support ou un document cité ne peut pas être supprimé.

**Conséquences**

- Positives : chaque règle de la table devient une contrainte de la base ou une clé étrangère obligatoire. Les sources n'ont plus aucune contrainte écrite à la main ; le cache en gagne une, simple à lire.
- Négatives : deux tables à lire pour afficher les sources (deux `include` Prisma) ; le message d'une violation est écrit deux fois, par le domaine pour le LLM et par l'interface pour le formateur.

## Révision du 2026-12-09

### Contexte

La V1 est recentrée sur ce que Claude utilisé seul ne fait pas : le profil du groupe, l'aisance du formateur et des générations vérifiées par le code (voir la [synthèse des entretiens](../entretiens/synthese.md) : le concurrent réel est Claude lui-même). Quatre points de cet ADR changent. Le parcours commun, la boucle de 3 corrections, la vérification des sources et la validation du formateur ne changent pas.

| Point | Avant | Après |
|---|---|---|
| Types de génération | `TEACHING_METHOD`, `LESSON_PLAN`, `CAPSULE`, `EXERCISES` | `TEACHING_METHOD`, `LESSON_PLAN`, `COURSE_MATERIAL` |
| Exercices par niveaux | Une génération à part | Une section **optionnelle** de la fiche méthode, et des sections du support de cours généré |
| Capsule | Contenu reformulé à partir d'un PDF | Remplacée par le **support de cours généré**, sur plusieurs jours ([ADR-0010](0010-generation-support-de-cours.md)) |
| Juge LLM | Un passage après la boucle, pour tous les types | **Hors du parcours de la V1.** Réactivé seulement si le contenu reste mauvais malgré le travail sur les prompts |
| Export | Port `DocumentExporter`, adaptateur PDF (Puppeteer) | **Impression par le navigateur** (`window.print`) d'un rendu construit à partir du JSON validé. Le port arrive en V2 avec son premier adaptateur côté serveur |

### Options écartées

| Point | Option écartée | Raison |
|---|---|---|
| Exercices | Garder une génération `EXERCISES` à part | Un quatrième type pour un contenu qui accompagne toujours une notion : la fiche méthode ou le support l'accueille déjà |
| Juge | Le garder en V1, non bloquant | Un appel au LLM de plus par génération, pour des avis que la validation par le code et la relecture du formateur couvrent déjà en grande partie |
| Export | Garder Puppeteer en V1 | Personne ne l'a demandé dans les entretiens. Une dépendance lourde (un navigateur) pour un résultat que l'impression du navigateur donne déjà |
| Export | Déclarer `DocumentExporter` en V1 avec un adaptateur « impression » | L'impression se fait dans le front : un port côté API sans adaptateur côté API serait vide. La règle « un port = un remplacement prévu » demande un premier adaptateur réel |

### Justification

1. **Moins de types, mieux contrôlés.** Trois générations au lieu de quatre, avec les mêmes règles d'exercices réutilisées à deux endroits.
2. **Le juge est un coût sans preuve de besoin.** Il revient si les évaluations (n° 10b et 13b du découpage) ou la relecture du formateur montrent un contenu faible malgré les prompts.
3. **Ce qui prépare Drive, OneDrive ou PPTX, ce n'est pas un port vide.** Ce sont deux règles : on exporte toujours à partir du JSON validé, et une retouche du formateur modifie ce JSON, jamais le HTML. Les adaptateurs V2 liront le même JSON.

### Conséquences

**Positives**

- Puppeteer n'est pas installé en V1 : une dépendance lourde de moins, aucun navigateur à durcir côté serveur.
- Un appel au LLM de moins par génération (le juge).
- Les règles d'exercices sont écrites une fois.

**Négatives et risques**

- **« Rien n'est exporté sans validation » n'est garanti que par l'interface en V1.** Le bouton « Imprimer » n'apparaît que pour une génération `APPROVED`, mais rien n'empêche d'imprimer la page de l'aperçu. La garantie côté serveur revient en V2 avec `DocumentExporter`.
- Le rendu imprimé dépend du navigateur (marges, sauts de page) : moins maîtrisé qu'un PDF produit par le serveur.
- Sans juge, une affirmation non sourcée mais plausible n'est relevée que par le formateur.

### Règles d'implémentation

Elles remplacent les règles correspondantes de la décision d'origine.

**Types**

- `GenerationKind` : `TEACHING_METHOD`, `LESSON_PLAN`, `COURSE_MATERIAL`. Les valeurs `CAPSULE` et `EXERCISES` disparaissent du schéma Zod et de l'enum Prisma. SQLite stocke le texte et aucune ligne de ces types n'existe : aucune migration de données.
- Les schémas `Capsule` et `ExerciseSet` ne sont pas écrits. Le support de cours généré suit l'[ADR-0010](0010-generation-support-de-cours.md).

**Exercices (fiche méthode et support de cours)**

- **Un seul schéma Zod `Exercise`** dans `packages/schemas` : `competencyCode`, `targetLevel` (0 à 3) **ou** `bonus: true` (exactement l'un des deux), `statement`, `solution`.
- **Une seule fonction pure de règles**, `checkExerciseCoverage`, qui reçoit une liste `{ competencyCode, targetLevel?, bonus }` et le profil (ou son absence). Règles inchangées : avec un profil, un exercice au moins pour chaque niveau où le groupe compte des apprenants sur la compétence ; sans profil, un par niveau de 0 à 3 ; dans tous les cas, au moins un bonus. Codes de règle fermés : `EXERCISE_LEVEL_MISSING`, `EXERCISE_BONUS_MISSING`.
- **Fiche méthode :** `exercises` est optionnel. La demande porte un paramètre `withExercises` ; les règles ne s'appliquent que s'il vaut `true`.
- **Statut des corrigés :** inchangé. `SolutionStatus` vaut `TO_VERIFY`, posé par le code, puis `VERIFIED` à la validation de la génération.

**Juge LLM**

- Aucun appel au juge en V1. `review_notes` reste en base, vide (`[]`).
- Le juge revient par une révision de cet ADR, avec la preuve du besoin : un résultat d'évaluation ou des exemples relevés par le formateur.

**Rendu et impression**

- **Aperçu et impression :** une fonction pure construit le HTML à partir du JSON de la génération. Tout texte produit par le LLM ou modifié par le formateur est échappé. Une feuille de style `@media print` met en page l'impression.
- **Le bouton « Imprimer »** n'apparaît que si la génération est `APPROVED`. Il appelle `window.print()` sur ce rendu.
- **Retouche :** elle modifie le JSON (revalidé par Zod et par les règles du type), jamais le HTML.
- **`DocumentExporter` (V2) :** port déclaré avec son premier adaptateur côté serveur (Google Drive, OneDrive ou PPTX). Il lit une génération `APPROVED` et son JSON. L'adaptateur PDF par Puppeteer n'est plus prévu.

**Glossaire**

| Métier (FR) | Code (EN) | Changement |
|---|---|---|
| Capsule de cours | `Capsule` | Retiré |
| Série d'exercices | `ExerciseSet` | Retiré |
| Exercice (fiche méthode ou support généré) | `Exercise` | Inchangé, schéma commun |
| Support de cours généré | voir [ADR-0010](0010-generation-support-de-cours.md) | Ajouté |

## Révision du 2026-12-11

### Contexte

La révision du 2026-12-09 demande qu'« une fonction pure construise le HTML à partir du JSON ». L'aperçu du plan et celui de la fiche méthode existent déjà dans le front (n° 13 et 17), sous forme de composants Angular : leur interpolation échappe tout le texte, sans `innerHTML`. Une fonction qui renvoie une chaîne HTML obligerait à échapper à la main, puis à l'afficher avec `[innerHTML]`.

### Décision

| Point | Avant | Après |
|---|---|---|
| Rendu de l'aperçu et de l'impression | Une fonction pure qui construit une chaîne HTML | Un **composant Angular sans état**, dont les seules entrées sont le JSON de la génération (et ses paramètres et erreurs restantes) |
| Validation du formateur | Règle sans route | `POST /generations/:generationId/approve` : `PENDING_VALIDATION` → `APPROVED`, `validated_at` posé |

### Options écartées

| Option | Raison |
|---|---|
| Fonction qui renvoie du HTML, affichée par `[innerHTML]` | L'échappement est écrit à la main, donc une erreur d'oubli possible ; le nettoyage d'Angular s'ajoute mais retire aussi des balises voulues. Le composant obtient le même résultat avec l'échappement d'Angular |

### Justification

Ce qui compte pour l'export de la V2 est inchangé : on imprime toujours à partir du JSON validé, jamais à partir d'un HTML stocké, et une retouche modifie le JSON. Un composant sans état qui ne lit que ce JSON respecte ces deux règles, et Angular échappe chaque texte du LLM (OWASP LLM05).

### Règles d'implémentation

- **Composant :** aucune requête et aucun état propre ; ses entrées sont le JSON de la génération. Aucun `innerHTML`, aucun `bypassSecurityTrust*`.
- **Validation :** seulement pour une génération du formateur connecté (sinon `404`, comme une génération qui n'existe pas) et seulement si elle est `PENDING_VALIDATION` (sinon `409 GENERATION_NOT_PENDING`). Le passage de statut et la condition tiennent dans une seule mise à jour : deux validations simultanées ne valident qu'une fois.
- **Erreurs restantes :** une génération qui en a peut être validée. Le formateur décide (règle de la V1), et l'impression garde la liste des règles non respectées.
- **Impression :** le bouton « Imprimer » n'apparaît qu'après la validation, et une feuille `@media print` n'imprime que le rendu de la génération.
- **Retouche (V1, plan de cours seulement) :** `PUT /lesson-plans/:generationId/content`, tant que le plan est `PENDING_VALIDATION`. Seuls les textes et les durées changent : mêmes jours, mêmes blocs du même type avec les mêmes notions, sources et activités, mêmes rappels (sinon `422 FRAME_CHANGED`). Le plan est revalidé par Zod et par les règles du plan, jamais par le LLM, et ses erreurs restantes sont recalculées. Comme les sources ne changent pas, leur vérification non plus : les `UNKNOWN_SOURCE` trouvées à la génération sont gardées telles quelles. La retouche de la fiche méthode demanderait d'enregistrer ses contraintes (fiches proposées, exclusions, extraits) : elle est reportée.

## Liens

- [ADR-0010 — Génération d'un support de cours](0010-generation-support-de-cours.md) : remplace la capsule (révision du 2026-12-09)
- [ADR-0001 — SDK d'accès au LLM](0001-choix-sdk-llm.md) : port `LlmProvider`, 3 corrections au maximum
- [ADR-0003 — Sources du profil de groupe](0003-sources-profil-groupe.md) : révision du 2026-12-04 (profil optionnel)
- [ADR-0005 — Ingestion de documents PDF](0005-ingestion-documents-pdf.md) : source des capsules, garde-fous
- [Récapitulatif du projet](../recap-copilote-pedagogique.md) : CA1, CA2, CA5, modèle « Plan de cours généré »
- Anthropic, [*Building effective agents*](https://www.anthropic.com/engineering/building-effective-agents) : évaluateur-optimiseur

## Révision du 2026-12-13

### Contexte

La révision du 2026-12-09 fixe deux codes de règle pour les exercices : `EXERCISE_LEVEL_MISSING` et `EXERCISE_BONUS_MISSING`. Ils ne vérifient qu'un minimum. La relecture du n° 25 (code et sécurité) relève trois cas qu'aucune règle ne corrige : un exercice sur une autre compétence que celle choisie, un énoncé ou un corrigé vide, et un nombre d'exercices sans limite (OWASP LLM10 : la proposition entière est renvoyée à chaque correction).

### Décision

| Code | Quand | Position |
|---|---|---|
| `EXERCISE_INVALID` | Un exercice porte sur une autre compétence que celle choisie, ou son énoncé ou son corrigé est vide | L'exercice (`exercise`, à partir de 1) |
| `EXERCISE_TOO_MANY` | Plus de 12 exercices (`MAX_EXERCISES`) | Aucune (`{}`) |

Les deux sont vérifiés par `checkExerciseCoverage`, donc corrigés dans la boucle comme les autres. Un exercice invalide ne compte pas pour la couverture des niveaux.

### Options écartées

| Option | Raison |
|---|---|
| Ne rien ajouter, laisser le formateur relever ces cas | Un exercice hors sujet ou vide serait marqué « vérifié » à la validation sans avoir été signalé |
| Réécrire la compétence de chaque exercice par le code | Masque l'erreur du LLM au lieu de la corriger ; ne règle ni les textes vides ni le nombre |
| Limites dans le schéma Zod (`min`, `max`) | Le schéma ne vérifie que la forme (règle des propositions) ; une erreur de schéma fait échouer l'appel au lieu d'être corrigée dans la boucle |

### Conséquences

- Deux messages de plus côté front, une ligne de plus dans la liste de contrôle de la fiche.
- 12 exercices au plus : 4 niveaux et un bonus en demandent 5, la marge laisse un deuxième exercice sur certains niveaux.

## Révision du 2026-12-14

### Contexte

La révision du 2026-12-09 prévoit l'impression par le navigateur (`window.print()`, feuille `@media print`), faite au n° 18. Elle impose un aperçu à plat : imprimé, un onglet n'affiche que son contenu. Le dev préfère un aperçu en onglets, plus lisible à l'écran, surtout pour un plan de plusieurs jours. Imprimer n'est pas un besoin exprimé pour la V1 : montrer et valider la génération suffit.

### Décision

| Point | Avant | Après |
|---|---|---|
| Aperçu | À plat, une partie après l'autre | **En onglets** : fiche méthode (Déroulé, Matière, Exercices si demandés, Sources) ; plan (un onglet par jour, Sources). Le fil conducteur, les erreurs restantes et les règles restent hors des onglets |
| Impression | Bouton « Imprimer » après validation, `window.print()`, feuille `@media print` | **Retirée de la V1** (bouton, feuille de style et tests supprimés). L'export revient en bonus, ou en V2 par le port `DocumentExporter` |
| Jour en erreur | Ligne du bloc en erreur | La ligne, et l'onglet du jour marqué d'une icône, pour trouver l'erreur sans ouvrir chaque jour |
| Corrigés d'une fiche | Tous `VERIFIED` d'un coup à la validation | **Cochés un à un** par le formateur (« Corrigé vérifié ») tant que la fiche attend sa validation : `PUT /generations/:generationId/exercises/:exerciseNumber/solution-status`, `VERIFIED` ou de nouveau `TO_VERIFY`. La validation est refusée (`409 SOLUTIONS_TO_VERIFY`) tant qu'un corrigé est à vérifier, et ne réécrit plus le contenu |
| Code dans un exercice | Texte normal | Corrigé dans un bloc à chasse fixe ; dans l'énoncé, le texte entre accents graves devient du code. Le texte est seulement découpé, toujours interpolé (OWASP LLM05) |

Le reste de la validation ne change pas : `APPROVED`, contenu figé par le trigger.

### Options écartées

| Option | Raison |
|---|---|
| Onglets à l'écran et rendu à plat à l'impression | Deux rendus à maintenir pour une impression que personne n'a demandée en V1 |
| `preserveContent` et CSS d'impression qui affiche tous les onglets | Dépend des classes internes de Material : fragile, et difficile à expliquer |
| Garder l'aperçu à plat | Un plan de 5 jours devient une longue page ; l'impression qui le justifiait n'est plus voulue |

### Conséquences

- **Valider sans tout lire** n'est plus possible pour les corrigés : chacun est coché par le formateur, et « Valider » attend le dernier (OWASP LLM09). Le reste de la fiche, dans d'autres onglets, reste sous sa responsabilité.
- **Pas de transaction** pour cocher un corrigé ni pour valider : seul le formateur modifie sa fiche, et le front n'envoie qu'une requête à la fois. Deux requêtes simultanées du même formateur (deux onglets du navigateur) pourraient encore se croiser : limite connue de la V1.
- Le support de cours généré ([ADR-0010](0010-generation-support-de-cours.md)) passe aussi ses corrigés à `VERIFIED` à la validation : à aligner sur cette règle à son incrément.
- CA5 devient : aperçu, retouche, validation. « Rien ne s'imprime sans validation » n'a plus d'objet ; « une génération validée n'est plus modifiable » reste.
- Le support de cours généré ([ADR-0010](0010-generation-support-de-cours.md)) n'est plus « imprimable » en V1 : il se consulte dans l'app ; son export suit le même chemin (bonus ou V2).

## Révision du 2026-12-15

### Contexte

Au n° 25, le formateur choisit la compétence des exercices (`competencyCode`, obligatoire avec `withExercises`). Elle sert à une seule chose : lire dans le profil du groupe les niveaux présents sur cette compétence, donc les niveaux à couvrir.

À l'usage, la notion et la compétence se contredisent. Une fiche sur les boucles, avec des exercices sur `DEV-ANGULAR-ROUTING`, ne contient aucun exercice de routing :

- le LLM ne reçoit que le code de la compétence, ni son libellé ni la description de ses niveaux ;
- le prompt lui dit que le sujet des exercices est la notion ;
- la recherche des extraits ne porte que sur la notion : aucun extrait de routing ;
- `EXERCISE_INVALID` vérifie seulement que le code est recopié, pas que l'exercice parle de la compétence.

Le besoin écrit (CA31) est « des exercices **sur une notion** ». Le formateur ne devrait pas avoir à choisir une deuxième source de vérité.

### Options

| Option | Avantages | Inconvénients | Retenue |
|---|---|---|---|
| **A. Exercices sur la notion, niveaux 0 à 3 toujours, plus un bonus** | Plus de contradiction possible ; formulaire plus simple ; règle constante, facile à expliquer | Le nombre d'exercices ne suit plus le profil du groupe | **Oui** |
| B. Niveaux déduits des compétences des sections trouvées, puis du profil | Garde l'adaptation au groupe sans rien demander au formateur | Environ ½ journée : `FoundSection` et le schéma de sortie de l'outil MCP exposent `competencyCodes` ; plusieurs compétences par notion à départager ; un PDF n'a pas de compétence | Non |
| C. Le LLM choisit la compétence dans le référentiel | Rien à saisir | Le LLM prend une décision que le code sait prendre ; pas mieux vérifiable | Non |
| D. Garder le champ, donner au LLM le libellé et les niveaux | Petit changement | La contradiction entre notion et compétence reste possible ; le formateur garde un choix de plus | Non |

### Décision

**Les exercices portent sur la notion de la fiche. Ils couvrent toujours les niveaux 0, 1, 2 et 3, plus un exercice bonus, avec ou sans profil de groupe.**

| Point | Avant | Après |
|---|---|---|
| Demande (`TeachingMethodRequest`) | `withExercises`, et `competencyCode` obligatoire avec lui | `withExercises` seul |
| Niveaux à couvrir | Ceux présents dans le groupe sur la compétence ; 0 à 3 sans profil ou sans niveau connu | **0 à 3, toujours** |
| Échelle donnée au LLM | « de 0 aucune connaissance à 3 maîtrise » | Une échelle générique, appliquée à la notion : 0 la découvre, 1 la reconnaît et la lit, 2 l'applique seul, 3 la combine ou l'adapte à un cas nouveau |
| Proposition du LLM (`ExerciseProposal`) | `competencyCode`, `statement`, `solution`, et `targetLevel` ou `bonus` | Sans `competencyCode` |
| Exercice enregistré (`Exercise`) | `competencyCode` obligatoire | `competencyCode` **facultatif en lecture**, pour relire les fiches déjà enregistrées ; jamais écrit |
| `EXERCISE_INVALID` | Autre compétence que celle choisie, énoncé ou corrigé vide | Énoncé ou corrigé vide |
| `EXERCISE_LEVEL_MISSING`, `EXERCISE_BONUS_MISSING`, `EXERCISE_TOO_MANY` | — | Inchangés |
| Refus `COMPETENCY_NOT_FOUND` | 404 si la compétence n'est pas du référentiel de la formation | Supprimé (API et message du front) |

Le profil du groupe reste utilisé par la fiche : exemples, rythme et écarts de prérequis. Il ne fixe plus le nombre d'exercices.

### Justification

1. **Le besoin est la notion.** CA31 demande des exercices sur une notion ; la compétence n'était qu'un moyen d'obtenir des niveaux.
2. **Une seule source de vérité.** Sans champ de compétence, la notion et les exercices ne peuvent plus se contredire.
3. **Le plus simple à expliquer** : une règle constante, sans lecture du profil ni du référentiel.
4. **Le coût de B ne se justifie pas en V1** : il touche le serveur MCP et ne règle pas le cas d'une notion trouvée seulement dans un PDF.

### Options écartées pour les fiches déjà enregistrées

| Option | Raison |
|---|---|
| Garder `competencyCode` obligatoire dans `Exercise` | Le LLM ne l'écrit plus : les nouvelles fiches ne passeraient plus le schéma |
| Le retirer de `Exercise` | Les schémas sont stricts : une fiche enregistrée avant cette révision ne se relirait plus (`GET /generations/:generationId` en erreur) |
| Vider la base (`migrate:reset`) | Perd les générations de démonstration ; à décider par le dev seulement |

### Conséquences

**Positives**

- Le bug « fiche sur les boucles sans exercice de routing » disparaît à sa source.
- Le formulaire perd un champ et la lecture du référentiel qui allait avec.
- La règle `requiredExerciseLevels` devient constante : moins de cas à tester.

**Négatives et risques**

- **Le nombre d'exercices ne suit plus le groupe** : un groupe sans débutant reçoit quand même un exercice de niveau 0. Le formateur peut l'ignorer. L'option B reste possible plus tard, sans changer la demande.
- **Toujours 5 exercices au moins** (4 niveaux et un bonus) : une fiche plus longue et un peu plus de tokens, loin du plafond de 16 000 et de `MAX_EXERCISES` (12).
- **Rien ne vérifie que l'exercice porte vraiment sur la notion** : pas de juge LLM en V1. C'est la relecture du formateur, qui coche chaque corrigé, qui le garantit (OWASP LLM09).
- **Le support de cours généré** ([ADR-0010](0010-generation-support-de-cours.md)) applique la même règle à chaque chapitre : niveaux 0 à 3 et un bonus, à son incrément.
- CA31 est réécrit dans le récapitulatif : « un exercice par niveau, de 0 à 3, plus un bonus ».

### Règles d'implémentation

- `packages/schemas` : retirer `competencyCode` de `TeachingMethodRequestSchema` et de ses contrôles (`superRefine`), et de `ExerciseProposalSchema` ; le rendre facultatif dans `ExerciseSchema`.
- `apps/api` : supprimer `checkCardRequest` pour la compétence et `COMPETENCY_NOT_FOUND` ; `requiredExerciseLevels` sans paramètre (ou une constante) ; `checkExerciseCoverage` sans `competencyCode` ; le prompt décrit l'échelle générique et dit que le sujet est la notion.
- `apps/web` : retirer le champ, la lecture du référentiel, l'effet qui réinitialise la compétence, le message `COMPETENCY_NOT_FOUND` et l'affichage du code dans l'aperçu (sauf s'il est présent sur une ancienne fiche).
- Tests : la couverture demande 0 à 3 avec et sans profil ; une ancienne fiche avec `competencyCode` se relit ; le prompt ne contient plus de compétence.


## Révision du 2026-12-15 : code mort

### Contexte

La revue complète du projet (`/review-projet`, 2026-12-15) relève trois mécanismes décidés par cet ADR que la base porte, mais qu'aucun code n'utilise :

- **le cache** (`cache_key`) : son index unique par formateur, la contrainte `CHECK` « clé vide si rejetée » et le trigger qui vide la clé à la purge d'un groupe existent, mais aucune clé n'est jamais calculée ni lue ;
- **le statut `REJECTED`** : aucune route ne rejette une génération ; seuls les tests l'écrivaient, à la main ;
- **les avis du juge** (`review_notes`) : le juge est hors de la V1 depuis la révision du 2026-12-09, la colonne reste toujours `[]`.

Chacun coûte une explication devant le jury (« à quoi sert cette colonne ? ») et des contraintes à reprendre à chaque migration qui reconstruit la table.

### Décision

Les trois sont retirés de la V1 : colonnes `cache_key` et `review_notes`, valeur `REJECTED` de `GenerationStatus`, `ReviewNoteSchema` et `ReviewCriterionSchema`, la contrainte `generations_rejected_without_cache_check`, l'index unique `(trainer_id, cache_key)` (remplacé par un index sur `trainer_id`) et le trigger `learner_groups_purge_clears_generation_cache`. Le trigger `generations_approved_immutable` est réécrit sans `review_notes`. `COURSE_MATERIAL` reste : le support de cours généré est prévu en V1 (n° 24, [ADR-0010](0010-generation-support-de-cours.md)).

| Mécanisme | Avant | Après |
|---|---|---|
| Cache | Colonne, index unique, `CHECK`, trigger de purge | Retiré ; une option de la V2 (recap, « Optimisations ») |
| Statut | `PENDING_VALIDATION`, `APPROVED`, `REJECTED` | `PENDING_VALIDATION`, `APPROVED` |
| Avis du juge | Colonne `review_notes`, toujours vide | Retirée, avec son schéma |

### Options écartées

| Option | Raison |
|---|---|
| Garder les trois et les documenter « prévu, non implémenté » | Moins cher, mais des colonnes toujours vides et des contraintes à justifier pour une fonction absente |
| Retirer le cache seul | Le cache est le plus lourd, mais `REJECTED` et `review_notes` restent aussi sans usage |

### Conséquences

**Positives**

- La table `generations` ne contient plus que ce que le code écrit ; une migration de moins à reprendre à chaque reconstruction.
- La purge d'un groupe n'a plus besoin de trigger : la clé étrangère `SET NULL` suffit.

**Négatives et risques**

- **Rejeter une génération n'est plus possible** : le formateur la laisse en attente, ou une suppression viendra plus tard (comme « supprimer mon profil », RGPD). Revenir au rejet demande une migration et une route.
- **Le cache revient par une migration** si on le veut en V2 : colonne, index unique par formateur et clé calculée (SHA-256 d'un JSON canonique, jamais de valeur du profil).
- **Le juge revient avec sa colonne**, par une nouvelle révision, s'il est réactivé.

### Règles d'implémentation

- Migration `remove_unused_generation_columns`, écrite à partir du script de `prisma migrate diff` : supprime d'abord les générations `REJECTED` (aucune n'est écrite par le code) et le trigger de purge, reconstruit la table avec son `CHECK` de version du profil, puis réécrit le trigger « génération validée figée ».
- Tests : la migration garde une génération avec ses sources et supprime une génération rejetée ; la purge d'un groupe délie encore ses générations ; une génération validée reste figée.
