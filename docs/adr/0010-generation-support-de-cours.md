# ADR-0010 — Génération d'un support de cours : sommaire, chapitres en file d'attente, sans indexation en V1

- **Statut :** accepté
- **Date :** 2026-12-09

## Contexte

La capsule ([ADR-0006](0006-parcours-generation.md), décision d'origine) était mal nommée. Le besoin réel : **produire un nouveau support de cours** sur une notion (par exemple les signals Angular), réparti sur un ou plusieurs jours, à partir d'une documentation officielle importée en PDF ([ADR-0005](0005-ingestion-documents-pdf.md)), et adapté au profil du groupe quand il existe. Le support contient de la matière et des exercices par niveau. Sa durée n'est pas une contrainte.

Ce qui le distingue de « Claude + un PDF », c'est ce que Claude seul n'a pas : le profil du groupe, une source vérifiée par le code pour chaque section, et la validation du formateur.

Trois contraintes viennent de cette taille :

- **Un support de plusieurs jours ne tient pas dans un seul appel au LLM** : sortie énorme, qualité qui baisse en route, plusieurs minutes d'attente, correction impossible.
- **Le formateur veut lancer la génération et revenir plus tard** pour tout relire.
- **Le projet dure deux semaines**, et la démo se fait en direct.

Faits vérifiés le 2026-12-09 :

- La documentation Angular est publiée sous licence **CC BY 4.0** ([angular.dev/license](https://angular.dev/license)) : la reformulation est permise, la citation de la source est obligatoire. Elle est publiée sous forme de site, pas de PDF : il faut imprimer en PDF les pages utiles.
- La **Message Batches API** d'Anthropic coûte 50 % de moins ; la plupart des lots se terminent en moins d'une heure, au plus en 24 heures (documentation du SDK).
- Les limites d'import de l'ADR-0005 s'appliquent au PDF source : 20 Mo, 200 pages, 1 000 morceaux, 120 s d'indexation.

## Options

Trois questions, chacune avec ses options.

**1. Format de sortie**

| Critère | **A. Sections du canevas `CourseMaterial`** | B. Schéma propre au support généré |
|---|---|---|
| Réutilisation | Schéma Zod des sections, limites de taille, indexation possible plus tard | Tout à écrire |
| Écart à combler | Les exercices du canevas ont une `difficulty` de 1 à 3, le référentiel des niveaux de 0 à 3 ; aucun statut de corrigé | Aucun |
| Jury | « Le LLM écrit dans notre format » | Un format de plus à expliquer |

**2. Exécution**

| Critère | A. Synchrone, un chapitre par requête | **B. File en base, un chapitre à la fois, construite sur A** | C. Message Batches API | D. BullMQ + Redis |
|---|---|---|---|---|
| Le formateur peut s'absenter | Non | Oui | Oui | Oui |
| Délai | 1 à 2 min par chapitre, à attendre | Quelques minutes au total | Imprévisible (jusqu'à 24 h) ; chaque correction relance un lot | Quelques minutes |
| Coût | Normal | Normal | −50 % | Normal + un conteneur |
| Nouvelle dépendance | Aucune | Aucune | Aucune | Redis, BullMQ |
| Démo en direct | Sûre | Sûre | Risquée | Sûre |

**3. Indexation du support validé**

| Critère | **A. Jamais en V1 : le support reste une génération imprimable** | B. Après validation, marqué « généré » | C. Dès la génération |
|---|---|---|---|
| Valeur | Le support existe et s'imprime | La fiche méthode et le plan s'en servent, Claude Desktop le voit (MCP) | — |
| Coût et risques | Aucun | Versions à gérer si un chapitre est régénéré, exposition par MCP, licence de la source transmise | Le LLM s'appuie sur ses propres textes, non relus |

## Décision

**Un support de cours généré (`COURSE_MATERIAL`) se construit en deux étapes : un sommaire réparti par jours, validé par le formateur, puis des chapitres générés un à un par une file d'attente en base, traitée dans l'API un chapitre à la fois ; chaque chapitre est écrit en sections du canevas (version `1.1`), relu puis validé par le formateur ; le support validé s'imprime et n'est pas indexé en V1.**

## Justification

1. **Des appels petits et vérifiables.** Un appel par sommaire, un appel par chapitre : chacun a sa validation par le code et sa boucle de 3 corrections ([ADR-0006](0006-parcours-generation.md)).
2. **Le formateur garde la main** (E5 : un assistant qui « fait tout » est inutile). Il valide le plan d'ensemble avant de payer la génération des chapitres, puis relit chaque chapitre.
3. **Un chapitre à la fois, et non en parallèle.** Le chapitre suivant reçoit le résumé des précédents (exemple fil rouge, exercices déjà posés) : c'est ce qui garde le support cohérent. En parallèle, les limites de débit et le plafond de dépense sont atteints vite. Pour un formateur absent, 4 ou 8 minutes ne changent rien.
4. **Une file en base plutôt qu'en mémoire.** La table des chapitres est déjà la liste des tâches : pas de structure en mémoire à reconstruire, et l'état survit à un redémarrage.
5. **B construit sur A.** Le premier incrément génère un chapitre en mode synchrone ; la file appelle ensuite ce même cas d'usage. Si la file prend du retard, la démo reste possible.
6. **La Batches API est écartée pour la V1**, malgré le coût : son délai est imprévisible et chaque correction relance un lot. Elle reste une piste si le coût devient un sujet.
7. **Le canevas plutôt qu'un nouveau format.** Les sections typées, leurs limites de taille et leur validation existent déjà ([ADR-0004](0004-canevas-et-decoupage-rag.md)). Elles rendent l'indexation possible plus tard sans réécriture.
8. **Pas d'indexation en V1.** Elle coûte un incrément entier (versions, MCP, licence) et la démo n'en a pas besoin. Elle devient un bonus.

## Conséquences

**Positives**

- La fonctionnalité la plus visible de la V1 repose sur des briques existantes : parcours commun, canevas, documents importés, règles d'exercices ([ADR-0006, révision du 2026-12-09](0006-parcours-generation.md#révision-du-2026-12-09)).
- Le formateur lance la génération des chapitres et revient plus tard.
- Aucune nouvelle dépendance.

**Négatives et risques**

- **C'est la fonctionnalité la plus chère de la V1** : environ trois incréments (sommaire, chapitre en synchrone, file) plus l'écran.
- **Une retouche d'un chapitre ne se répercute pas sur les chapitres déjà générés.** Le sommaire validé sert de contrat entre les chapitres ; c'est lui qui garantit la cohérence.
- **Coût :** N chapitres, plus leurs corrections. Bornés par les limites ci-dessous.
- **Une file dans l'API suppose une seule instance de l'API.** Vrai en V1. Deux instances prendraient la même tâche : à revoir en V3.
- **La licence de la source n'est pas enregistrée** à l'import (ADR-0005 ne prévoit qu'une attestation d'absence de données personnelles). La mention de licence sur le support imprimé est à trancher avant l'incrément d'impression du support.
- **L'adaptation au profil n'est pas vérifiable par le code.** Seul le formateur en juge à la validation.

## Le parcours

```mermaid
flowchart TD
    A[Demande : notion, PDF importé,<br/>groupe optionnel] --> B[LLM : sommaire<br/>jours, chapitres, exemple fil rouge]
    B --> C{Règles du sommaire<br/>3 corrections max.}
    C --> D{Le formateur valide<br/>le sommaire}
    D -- retouche --> C
    D -- validé --> E[Chapitres créés<br/>NOT_STARTED]
    E --> F[Générer un chapitre<br/>ou tous : QUEUED]
    F --> G[Worker de l'API<br/>un chapitre à la fois]
    G --> H{Règles du chapitre<br/>3 corrections max.}
    H -- valide ou 3 corrections --> I[TO_REVIEW]
    H -- erreur du LLM --> J[FAILED<br/>bouton Relancer]
    I --> K{Le formateur relit}
    K -- retouche --> I
    K -- relu --> L[REVIEWED]
    L --> M{Tous relus :<br/>valider le support}
    M --> N[APPROVED<br/>impression]
```

## Règles d'implémentation

**Types et glossaire**

| Métier (FR) | Code (EN) |
|---|---|
| Support de cours généré (type de génération) | `GenerationKind` = `COURSE_MATERIAL` |
| Sommaire d'un support généré | `CourseMaterialOutline` |
| Chapitre d'un support généré | `CourseMaterialChapter` |
| Statut d'un chapitre | `ChapterStatus` |
| Exemple fil rouge (choisi dans le sommaire) | `runningExample` |
| Origine d'un support (rédigé ou généré) | `MaterialOrigin` (`AUTHORED`, `GENERATED`) |

**Schémas (`packages/schemas`)**

- **`CourseMaterialOutline`** : `title`, `trainingCode`, `targetCompetencies`, `runningExample` (texte court : l'exemple qui relie les chapitres, tiré du bagage dominant s'il y a un profil), `days` : liste de `{ day, chapters }`, chaque chapitre `{ number, title, objectives, notions, mainCompetency, pages }` (`pages` : pages du PDF prévues pour ce chapitre).
- **Contenu d'un chapitre** : `{ summary, sections }`, où chaque section est `{ section, sources }`. `section` suit le schéma des sections du canevas `1.1` ; `sources` est une liste non vide de `{ kind: 'DOCUMENT', documentId, page }` ou `{ kind: 'MATERIAL', materialId, version, sectionId }`. `summary` (court) sert au chapitre suivant.
- **Canevas `1.1`** ([ADR-0004, révision du 2026-12-09](0004-canevas-et-decoupage-rag.md#révision-du-2026-12-09)) : une section `EXERCISE` peut porter `targetLevel` (0 à 3) ou `bonus: true`. Dans un chapitre généré, l'un des deux est obligatoire.
- **Limites** (constantes nommées, valeurs de départ ajustables sans ADR) : `MAX_CHAPTERS = 12`, `MAX_SECTIONS_PER_CHAPTER = 8`, `MAX_EXERCISES_PER_CHAPTER = 6`. `max_tokens` borné pour chaque appel (LLM10).

**Règles du domaine (fonctions pures, testées unitairement)**

- **Sommaire :** jours numérotés à partir de 1 sans trou (`DAY_NUMBERING`), chapitres numérotés de 1 à N sans trou, au plus `MAX_CHAPTERS` (`TOO_MANY_CHAPTERS`) ; chaque chapitre a au moins une notion et une `mainCompetency` du référentiel de la formation (`UNKNOWN_COMPETENCY`) ; les pages citées existent dans le document (`PAGE_OUT_OF_RANGE`).
- **Chapitre :** chaque section a au moins une source (`SECTION_SOURCE_MISSING`) ; toute source fait partie des extraits fournis (`UNKNOWN_SOURCE`, règle commune de l'ADR-0006) ; au plus `MAX_SECTIONS_PER_CHAPTER` sections et `MAX_EXERCISES_PER_CHAPTER` exercices ; couverture des exercices par `checkExerciseCoverage` ([ADR-0006, révision du 2026-12-09](0006-parcours-generation.md#révision-du-2026-12-09)) sur la `mainCompetency` du chapitre.
- Les violations suivent l'ADR-0006 : `{ rule, location }` en base, codes fermés, position en entiers (`location.day`, `location.section`, et `location.chapter` ajouté).

**Base (`packages/db`)**

- La génération (`generations`, `kind = COURSE_MATERIAL`) porte le **sommaire** dans `content`, le statut d'ensemble, le groupe et la version de son profil.
- **Table `course_material_chapters`** : `generation_id` (`ON DELETE CASCADE`), `number`, clé primaire `(generation_id, number)` ; `status` (`ChapterStatus` : `NOT_STARTED`, `QUEUED`, `RUNNING`, `FAILED`, `TO_REVIEW`, `REVIEWED`) ; `content` (JSON, `null` tant que le chapitre n'est pas généré) ; `remaining_errors` ; `queued_at`, `started_at`, `finished_at`.
  - `CHECK` : `content` est non nul quand le statut vaut `TO_REVIEW` ou `REVIEWED`.
  - Trigger : le contenu d'un chapitre ne change plus quand sa génération est `APPROVED` (même principe que `generations_approved_immutable`).
  - Index sur `(status, queued_at)` pour la file.
- `content` et `remaining_errors` sont revalidés par Zod avant chaque écriture et après chaque lecture.
- **Sources :** écrites dans `generation_document_sources` et `generation_material_sources` **à la validation du support**, dans la même transaction que le passage à `APPROVED`, à partir du contenu final des chapitres. Un chapitre régénéré ne laisse donc aucune source périmée.

**Étapes et cas d'usage (module `teaching-assistant`)**

- **Créer le sommaire :** parcours commun de l'ADR-0006 (contexte, extraits encadrés par `<document>`, génération, règles, 3 corrections). Résultat : une génération `PENDING_VALIDATION` sans chapitre.
- **Valider le sommaire :** crée les lignes de chapitres en `NOT_STARTED`. Dès qu'un chapitre existe, le sommaire n'est plus modifiable (refus par le code, `409`).
- **Générer un chapitre :** contexte = sommaire validé, fiche du chapitre, profil (optionnel), extraits du PDF choisi et des supports pour les notions du chapitre, `summary` des chapitres déjà générés. Les résumés et les extraits sont encadrés comme des données (`<document>`). Même boucle de 3 corrections. Ce cas d'usage est le même en synchrone (premier incrément) et dans la file.
- **Profil modifié :** si la version du profil du groupe n'est plus celle enregistrée sur la génération, ou si le groupe a été purgé, la génération d'un chapitre est refusée (`GROUP_PROFILE_CHANGED`) : le formateur recrée le support. Aucune copie du profil n'est stockée dans la génération (durées de conservation de l'ADR-0003).
- **Relire un chapitre :** retouche du JSON (revalidé par Zod et par les règles du chapitre), puis `TO_REVIEW` → `REVIEWED`. Relancer un chapitre `TO_REVIEW` ou `FAILED` le remet en file.
- **Valider le support :** permis seulement si tous les chapitres sont `REVIEWED`. Passe la génération à `APPROVED`, les corrigés à `VERIFIED`, et écrit les sources.

**File d'attente (second incrément)**

- **La table des chapitres est la file.** Pas de structure en mémoire ni de nouvelle dépendance.
- **Un seul worker dans l'API**, démarré avec le module : il prend le chapitre `QUEUED` le plus ancien (`queued_at`), le passe en `RUNNING`, appelle le cas d'usage « générer un chapitre », puis écrit `TO_REVIEW` ou `FAILED`. Un seul chapitre à la fois pour toute l'API. Il est réveillé à chaque mise en file, et toutes les 10 s par sécurité.
- **Ordre :** les chapitres d'un même support sont traités dans l'ordre de leur numéro, pour que chacun reçoive le résumé des précédents.
- **Délai :** un chapitre est arrêté au bout de 3 minutes (`AbortSignal` sur l'appel au LLM) et passe en `FAILED`. Aucune relance automatique en dehors des relances du SDK.
- **Redémarrage de l'API :** au démarrage, les chapitres `RUNNING` passent en `FAILED`. Les chapitres `QUEUED` sont repris.
- **Limites :** au plus un support par formateur avec des chapitres `QUEUED` ou `RUNNING` (sinon `409`). Le formateur peut retirer de la file un chapitre `QUEUED` (retour à `NOT_STARTED`). Un chapitre `RUNNING` ne s'annule pas en V1.
- **Suivi à l'écran :** le front relit la génération et l'état de ses chapitres toutes les 5 s tant qu'un chapitre est `QUEUED` ou `RUNNING`, puis s'arrête. Pas de SSE ni de WebSocket.
- **Journaux (A09) :** identifiants de génération, numéro du chapitre, statut, durée. Jamais le contenu ni les extraits.

**Accès (A01)**

- Toute lecture ou action sur un chapitre passe par sa génération, lue avec le filtre `trainerId` du formateur courant (sinon `404`). Le worker utilise le `trainerId` enregistré sur la génération, jamais une valeur reçue d'une requête.
- Le PDF choisi doit appartenir à une formation du formateur et ne pas être retiré ([ADR-0005](0005-ingestion-documents-pdf.md)).

**Impression**

- Rendu HTML construit à partir du sommaire et des chapitres, tout texte échappé, impression par le navigateur ([ADR-0006, révision du 2026-12-09](0006-parcours-generation.md#révision-du-2026-12-09)). Le bouton n'apparaît que pour un support `APPROVED`.
- L'en-tête imprimé cite le titre du document source et les pages utilisées. La mention de licence (par exemple « CC BY 4.0 ») est à trancher avant cet incrément : champ ajouté à l'import (révision de l'ADR-0005) ou mention fixe pour la démo.

**Indexation (bonus, hors V1)**

- Un support `APPROVED` pourra devenir un `CourseMaterial` `1.1` : identifiant, version, `owner` et `confidentiality` posés par le code, `origin = GENERATED`, sections des chapitres mises bout à bout avec un identifiant préfixé par le chapitre, puis l'indexation existante (y compris le contrôle des 512 tokens). Une révision de cet ADR décidera des versions et de l'exposition par MCP.

## Liens

- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : parcours commun, règles d'exercices, impression (révision du 2026-12-09)
- [ADR-0004 — Canevas des supports](0004-canevas-et-decoupage-rag.md) : sections typées, canevas `1.1`
- [ADR-0005 — Ingestion de documents PDF](0005-ingestion-documents-pdf.md) : source du support, limites, encadrement des extraits
- [ADR-0003 — Sources du profil de groupe](0003-sources-profil-groupe.md) : profil optionnel, durées de conservation
- [ADR-0001 — SDK d'accès au LLM](0001-choix-sdk-llm.md) : port `LlmProvider`
- [Synthèse des entretiens](../entretiens/synthese.md) : E4 (capsules), E5 (le formateur garde la main)
- Anthropic, [*Building effective agents*](https://www.anthropic.com/engineering/building-effective-agents) : enchaînement de prompts et évaluateur-optimiseur
