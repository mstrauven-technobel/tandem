# ADR-0006 — Parcours d'une génération : de la demande à l'export

- **Statut :** accepté
- **Date :** 2026-12-04
- **Révision :** 2026-12-04, après relecture du code existant : cache vidé au rejet, trigger « figée » limité au contenu, deux tables de sources, violations stockées sans texte du LLM, `days` (voir [Révision du 2026-12-04](#révision-du-2026-12-04))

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
- **Plan** : `LessonPlanProposal = { storyline, days }`.
- **Tests du n° 5c** : le rejet sans clé vidée est refusé ; une génération validée refuse une modification de son contenu mais accepte la purge de son groupe et sa suppression ; une version de support ou un document cité ne peut pas être supprimé.

**Conséquences**

- Positives : chaque règle de la table devient une contrainte de la base ou une clé étrangère obligatoire. Les sources n'ont plus aucune contrainte écrite à la main ; le cache en gagne une, simple à lire.
- Négatives : deux tables à lire pour afficher les sources (deux `include` Prisma) ; le message d'une violation est écrit deux fois, par le domaine pour le LLM et par l'interface pour le formateur.

## Liens

- [ADR-0001 — SDK d'accès au LLM](0001-choix-sdk-llm.md) : port `LlmProvider`, 3 corrections au maximum
- [ADR-0003 — Sources du profil de groupe](0003-sources-profil-groupe.md) : révision du 2026-12-04 (profil optionnel)
- [ADR-0005 — Ingestion de documents PDF](0005-ingestion-documents-pdf.md) : source des capsules, garde-fous
- [Récapitulatif du projet](../recap-copilote-pedagogique.md) : CA1, CA2, CA5, modèle « Plan de cours généré »
- Anthropic, [*Building effective agents*](https://www.anthropic.com/engineering/building-effective-agents) : évaluateur-optimiseur
