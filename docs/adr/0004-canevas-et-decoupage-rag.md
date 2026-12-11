# ADR-0004 — Canevas des supports et unité de découpage du RAG

- **Statut :** accepté
- **Date :** 2026-12-01
- **Révision :** 2026-12-04, portée précisée : la décision vaut pour les supports au format du canevas et les fiches méthode, pas pour les documents importés (voir [Révision du 2026-12-04](#révision-du-2026-12-04)) ; 2026-12-09, canevas `1.1` : niveau visé des exercices et origine d'un support (voir [Révision du 2026-12-09](#révision-du-2026-12-09))

## Contexte

Le RAG de Tandem indexe deux corpus dans ChromaDB : les **supports de cours** (`course_materials`) et les **fiches méthode** (`teaching_methods`). Le récapitulatif fixe les métadonnées d'un support (formation, module, compétences visées et prérequises, objectifs, propriétaire, confidentialité, version), mais pas ses sections ni ce qui est transformé en vecteur.

Plusieurs éléments du récapitulatif dépendent de ce choix :

- le **jeu d'évaluation** référence un passage attendu : `{ question, expectedMaterialId, expectedSection }` ;
- l'optimisation « **réindexer seulement les sections modifiées** » (hachage par section) ;
- le **principe du canevas** : les supports contiennent des éléments qu'un LLM ne peut pas deviner (conventions internes, exercices numérotés, pièges observés), ce qui permet de prouver l'apport du RAG ;
- la recherche filtrée par formation, module et compétences (`search_course_materials`).

Faits vérifiés le 01/12/2026 :

- **multilingual-e5-small** ([carte du modèle](https://huggingface.co/intfloat/multilingual-e5-small)) : au-delà de 512 tokens, le texte est **tronqué sans erreur** (« Long texts will be truncated to at most 512 tokens ») ; chaque texte doit commencer par `passage: ` ou `query: `, sinon la performance baisse ; vecteurs de 384 dimensions. Le portage Transformers.js est `Xenova/multilingual-e5-small`.
- **ChromaDB 1.x** ([ajout de données](https://docs.trychroma.com/docs/collections/add-data), [filtres](https://docs.trychroma.com/docs/querying-collections/metadata-filtering)) : une métadonnée peut être un tableau de valeurs de même type, filtrable avec `$contains` ; les tableaux vides sont interdits. La documentation ne précise pas la version 1.x qui a introduit les tableaux.

## Options

| Critère | **A. Section typée = un morceau** | B. Taille fixe avec chevauchement | C. Section typée, sous-découpée si trop longue |
|---|---|---|---|
| Recherche filtrable par type (pièges, exercices) | Oui | Non | Oui |
| Jeu d'évaluation (`expectedSection`) | Direct | Inutilisable | Direct |
| Réindexation par section | Direct | Non | Direct |
| Texte tronqué en silence par le modèle | Impossible : section trop longue refusée | Impossible | Impossible : sous-découpage |
| Supports au format libre (V2, CA19) | Après structuration selon le canevas | Natif | Après structuration selon le canevas |
| Code à écrire | Faible | Faible | Moyen (découpage par paragraphes) |
| Explication au jury | Très simple | Classique, mais le sens d'un passage est coupé | Plus longue |

## Décision

**Un support est une suite de sections typées, et chaque section est un morceau indexé, vectorisé avec son contexte (titre du support et de la section) et refusé s'il dépasse 512 tokens ; une fiche méthode est un morceau, dont seul le résumé est vectorisé.**

## Justification

1. **Le type de section porte la valeur du RAG.** Filtrer sur les pièges ou les exercices d'une compétence montre ce qu'un LLM seul ne peut pas deviner. Un découpage en taille fixe (B) perd cette information.
2. **Une seule unité partout.** La section est déjà l'unité du jeu d'évaluation et de la réindexation par hachage. Le jury suit un seul fil : section écrite, section indexée, section retrouvée, section évaluée.
3. **Rien n'est tronqué en silence.** Le modèle ignore la fin d'un texte trop long sans le signaler. Une section trop longue est donc refusée à l'indexation, avec un message clair.
4. **Les données de la V1 sont fictives et écrites par nous** : on peut garder des sections courtes. Le sous-découpage (C) n'apporte rien tant qu'aucun support au format libre n'arrive.
5. **Passer à C reste peu coûteux** grâce à l'identifiant de section stocké à part (voir les règles ci-dessous) : un incrément, limité à l'indexation.

## Conséquences

**Positives**

- Recherche filtrable par formation, module, compétence et type de section.
- Évaluation du RAG mesurable section par section.
- Réindexation partielle possible (sections dont le hachage a changé).

**Négatives et risques**

- **Écrire des sections courtes est une contrainte** pour les données fictives : une explication longue doit être répartie sur plusieurs sections `CONCEPT`.
- **Une section très courte** (un résumé d'une ligne) peut remonter comme un résultat pauvre. À surveiller avec le jeu d'évaluation.
- **Supports au format libre (V2)** : ils devront être structurés en sections avant l'indexation, ce que le récapitulatif prévoit déjà (CA19).
- **Sortie vers C** : si des supports au format libre arrivent ou si la limite gêne l'écriture des données, on passe à l'option C par un nouvel ADR, sans toucher au domaine, au serveur MCP ni aux workflows.

## Structure du canevas (version `1.0`)

**Support de cours (`CourseMaterial`)**

| Champ | Exemple | Remarque |
|---|---|---|
| `id` | `dev-loops` | Identifiant stable |
| `title`, `trainingCode`, `module` | « Les boucles », `DEV`, « Bases de Java » | |
| `version`, `templateVersion` | `3`, `"1.0"` | |
| `owner` | `TECHNOBEL` | Une organisation, jamais une personne |
| `confidentiality` | `INTERNAL` | `PUBLIC`, `INTERNAL`, `CONFIDENTIAL` |
| `targetCompetencies`, `prerequisiteCompetencies` | `["DEV-LOOPS"]`, `["DEV-VARIABLES"]` | Codes du référentiel |
| `objectives` | « Écrire une boucle `for` sur un tableau » | |
| `sections` | voir ci-dessous | Au moins une section |

**Sections** : champs communs `id` (stable dans le support, ex. `pitfall-off-by-one`), `kind`, `title`, `content` (Markdown), `competencyCodes`.

| `kind` | Champs propres | Rôle |
|---|---|---|
| `INTRODUCTION` | — | Contexte, pourquoi apprendre la notion |
| `CONCEPT` | `notion` | Notion enseignée ; c'est ce libellé que cite un plan de cours (`TheoryBlock.notions`) |
| `EXERCISE` | `number`, `difficulty` (1 à 3), `durationMin`, `solution` | Exercice numéroté (non devinable) |
| `PITFALL` | — | Piège observé et façon de l'aborder (non devinable) |
| `CONVENTION` | — | Règle interne et sa raison (non devinable) |
| `SUMMARY` | — | Récapitulatif |

**Fiche méthode (`TeachingMethod`)** : `code`, `name`, `principle`, `goals` (valeurs fermées : `INTRODUCE_NOTION`, `PRACTICE`, `REVIEW`, `ENGAGE_PASSIVE_GROUP`), `suitedFor` (valeurs fermées : participation, taille du groupe, hétérogénéité), `steps` (étapes ordonnées avec durée), `typicalDurationMin` (`min`, `max`), `materials`, `variants`, `guidedVersion` (pour une aisance « à découvrir », CA14), `source` (LLM09).

## Règles d'implémentation

- **Schémas Zod** dans `packages/schemas` : `CourseMaterial` avec une union discriminée sur `kind` pour les sections, `TeachingMethod`, `Competency`. Le type de chaque section est vérifié par le schéma, pas par des `if` dans l'indexation.
- **Un morceau = une section.** Identifiant du morceau : `{materialId}:{version}:{sectionId}#0`. L'identifiant de section est **aussi stocké dans une métadonnée séparée** `sectionId`. Le jeu d'évaluation, la réindexation et le regroupement des résultats s'appuient sur `sectionId`, jamais sur l'identifiant du morceau (c'est ce qui rend le passage à l'option C bon marché).
- **Texte vectorisé** : `passage: {titre du support} — {titre de la section}`, puis le contenu. Le contenu seul est conservé pour l'affichage et le prompt. Une question est vectorisée avec le préfixe `query: `.
- **Limite de taille** : le schéma Zod refuse une section de plus de 1 500 caractères (premier garde-fou) ; l'indexation compte les tokens du texte vectorisé avec le tokenizer du modèle et **refuse** toute section au-delà de 512 tokens, en citant le support et la section. Jamais de troncature silencieuse.
- **Métadonnées ChromaDB** d'un morceau de support : `materialId`, `version`, `sectionId`, `kind`, `trainingCode`, `module`, `competencyCodes` (tableau, clé omise s'il est vide).
- **Fiche méthode** : un morceau par fiche. Texte vectorisé : `passage: {name}` suivi du principe et des objectifs. Métadonnées : `code`, `goals`, `suitedFor`. La fiche complète est relue après la recherche.
- **Le contenu des supports est une donnée** (LLM01) : délimité et étiqueté dans les prompts, comme le prévoit `.claude/rules/llm.md`.

## Notes de mise en œuvre (n° 9, 2026-12-03)

Précisions apportées en implémentant l'indexation, sans changer la décision.

| Point | Ce qui a été fait | Pourquoi |
|---|---|---|
| Métadonnées d'un morceau de support | `owner` et `confidentiality` ajoutées à la liste ci-dessus | Prêtes pour le cloisonnement par organisation et par confidentialité (V3), sans réindexer |
| `suitedFor` d'une fiche | Aplati en clés simples (`participation`, `heterogeneity`, `groupSizeMin`, `groupSizeMax`) | ChromaDB n'accepte pas d'objet imbriqué en métadonnée |
| Objectifs dans le texte vectorisé | Libellés français (« faire pratiquer »…), pas les codes (`PRACTICE`) | Les questions des formateurs sont en français : le modèle rapproche des mots, pas des codes |
| Fiche complète | Stockée en JSON comme document du morceau, revalidée par Zod à la lecture | Aucune table ne la garde (SQLite n'a que `code` et `name`) ; une donnée relue est revalidée |
| Empreinte d'une version | `content_hash` (SHA-256 du support validé par Zod) dans `material_versions` | Même version avec un autre contenu → refusé : un numéro de version désigne toujours un seul contenu (CA9) |
| Bornes des fiches | `.max()` sur le nom, le principe, chaque élément de liste et le nombre d'étapes et d'éléments | La fiche entière part dans le prompt, pas seulement son texte vectorisé (LLM10) |
| Solution d'un exercice | Comptée en tokens comme un passage, même limite de 512 | Elle n'est pas vectorisée mais accompagne sa section vers le LLM |

## Révision du 2026-12-04

La décision ne change pas pour les supports et les fiches méthode. Un troisième corpus arrive en V1 : les **documents de référence importés** (PDF d'une documentation officielle, pour les capsules ; [ADR-0005](0005-ingestion-documents-pdf.md)). Ils n'ont pas de canevas : on ne peut ni les découper en sections typées ni refuser un passage trop long, puisque personne ne peut le réécrire.

| Règle | Supports et fiches méthode (cet ADR) | Documents importés (ADR-0005) |
|---|---|---|
| Unité de découpage | Section typée du canevas | Paragraphes d'une page, regroupés |
| Passage de plus de 512 tokens | **Refusé**, avec un message | **Redécoupé** (paragraphes, puis phrases) |
| Troncature silencieuse | Jamais | Jamais |
| Collection ChromaDB | `course_materials`, `teaching_methods` | `reference_documents` |
| Exposé par le serveur MCP | Oui (`course_materials`) | Non |

Ce n'est pas le passage à l'option C (sous-découpage des supports) : les supports gardent le refus.

## Révision du 2026-12-09

La décision ne change pas. Le support de cours généré ([ADR-0010](0010-generation-support-de-cours.md)) écrit ses chapitres en sections du canevas. Deux écarts sont à combler, d'où une version `1.1` du canevas, compatible avec la `1.0`.

| Point | Canevas `1.0` | Canevas `1.1` | Pourquoi |
|---|---|---|---|
| Niveau d'un exercice | `difficulty` de 1 à 3, propre au support | `difficulty` inchangé, plus **`targetLevel` (0 à 3) ou `bonus: true`**, optionnels | Les règles d'exercices suivent les niveaux du référentiel (0 à 3) et demandent un bonus ([ADR-0006, révision du 2026-12-09](0006-parcours-generation.md#révision-du-2026-12-09)) |
| Origine d'un support | Implicite : rédigé à la main | **`origin`** : `AUTHORED` ou `GENERATED`, optionnel, `AUTHORED` par défaut | Un support généré ne doit jamais passer pour un support rédigé, s'il est indexé un jour (bonus) |

**Option écartée :** garder la `1.0` et traduire `difficulty` en niveau. Les deux échelles ne se recouvrent pas (pas de niveau 0, pas de bonus).

**Règles d'implémentation ajoutées**

- `templateVersion` accepte `"1.0"` et `"1.1"`. Les champs nouveaux sont refusés dans un support `1.0` : un support déclare la version qu'il utilise.
- Une section `EXERCISE` porte au plus l'un des deux, `targetLevel` ou `bonus`. Dans un chapitre généré, l'un des deux est obligatoire (règle de l'ADR-0010).
- Les supports de `data/` restent en `1.0` : leurs empreintes ne changent pas, aucune réindexation.
- Le statut d'un corrigé (`SolutionStatus`) n'entre pas dans le canevas : il appartient à la génération ([ADR-0006](0006-parcours-generation.md)).

## Révision du 2026-12-11

La décision ne change pas : le découpage, le texte vectorisé et les métadonnées des morceaux restent ceux de cet ADR. Un point s'ajoute : **chaque version d'un support garde aussi le support entier, en SQLite**.

**Pourquoi.** Le serveur MCP doit rendre un support complet dans sa version courante (`get_course_material`, ressource `material://{id}`, [ADR-0013](0013-canal-principal-mcp-perimetre-ferme.md)). Or rien ne le permettait. ChromaDB ne garde que le texte de chaque section, sans son titre ni sa place dans le support, et ni les objectifs ni le corrigé des exercices n'étaient stockés nulle part.

| Option | Ce qu'on relit | Coût | Retenue |
|---|---|---|---|
| **Support validé en JSON dans `material_versions.content`** | Le support exact, au format du canevas, corrigés compris | Une colonne, une migration, l'indexeur l'écrit | **Oui** |
| Titre et position de chaque section dans les métadonnées ChromaDB | Les sections ordonnées et titrées, sans objectifs ni corrigés | Réindexer tout | Non : `material://` ne serait pas le canevas |
| Relire les fichiers de `data/` | Le fichier, s'il existe encore | Aucun | Non : les fichiers ne sont qu'une source d'import, qui disparaît en V2 |

**Règles d'implémentation ajoutées**

- `material_versions.content` (JSON) : le support tel que validé par Zod, celui dont `content_hash` est l'empreinte. Écrit par l'indexeur avec la version.
- La colonne est facultative pour les seules versions indexées avant elle. `npm run index` la remplit une fois, après avoir vérifié l'empreinte. Le déclencheur `material_versions_immutable` n'autorise que ce remplissage : une version reste immuable, et un contenu enregistré ne change jamais. Pas de remise à zéro de la base, les générations sont gardées.
- Toute lecture de `content` est revalidée par `CourseMaterialSchema` (une donnée relue est revalidée). Une version sans contenu est signalée comme telle, jamais reconstruite depuis ChromaDB.
- ChromaDB reste la seule source de la recherche. SQLite garde le support pour le relire, pas pour chercher dedans.
- Le corrigé d'un exercice (`solution`) est désormais stocké : c'est là que le relira tout code qui en a besoin.

## Liens

- [ADR-0010 — Génération d'un support de cours](0010-generation-support-de-cours.md) : sections du canevas `1.1` dans les chapitres générés

- [ADR-0005 — Ingestion de documents PDF](0005-ingestion-documents-pdf.md) : découpage des documents importés
- [Récapitulatif du projet](../recap-copilote-pedagogique.md) : sections « Données », « Serveur MCP », « Performance et optimisation » (réindexation par section), jeu d'évaluation
- [Découpage de la V1](../decoupage-v1.md) : incréments n° 3 (schémas), n° 7 (embeddings), n° 9 (indexation), n° 10 (évaluation)
- [ADR-0002 — Version du SDK MCP](0002-version-sdk-mcp.md) : la ressource `template://course-material` expose ce canevas
- [ADR-0013 — Canal principal et périmètre du serveur MCP](0013-canal-principal-mcp-perimetre-ferme.md) : `get_course_material` et `material://{id}` relisent le support entier
