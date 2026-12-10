# ADR-0011 — Détection des écarts de prérequis : seuil fixe, inconnus à part, profil comme périmètre

- **Statut :** accepté
- **Date :** 2026-12-10

## Contexte

Le cas CA8 demande une alerte : « X apprenants n'ont pas le prérequis Y ». La règle métier du recap dit : « un écart de prérequis est signalé dès qu'au moins un apprenant n'a pas le niveau requis » (`PrerequisiteGap`, domaine). Le n° 13 envoie pour l'instant une liste d'écarts vide au prompt de la fiche méthode. Le n° 13c doit la remplir. Le découpage demandait de trancher deux points avant l'incrément. La lecture du code en a fait apparaître un troisième.

1. **Le seuil du « niveau requis »** : aucun schéma ne dit à partir de quel niveau un prérequis est acquis.
2. **Les niveaux inconnus** : la saisie à cocher accepte `unknown` quand le formateur ne connaît pas le niveau de certains apprenants.
3. **Les compétences à contrôler** : la demande de fiche méthode ne contient qu'une notion en texte libre, sans compétence visée.

Faits vérifiés le 10/12/2026 dans le dépôt :

- Le profil de groupe donne, par compétence, le nombre d'apprenants à chaque niveau : `0`, `1`, `2`, `3` et `unknown`. La somme vaut la taille du groupe (`packages/schemas/src/group-profile.ts`).
- Chaque compétence a quatre descriptions de niveau, de 0 (aucun) à 3 (maîtrise). Par exemple, pour `DEV-VARIABLES` : 1 « lit une déclaration et comprend sa valeur », 2 « déclare des variables et les modifie ».
- La relation « est prérequis de » est en base : table `competency_prerequisites` (`packages/db/prisma/schema.prisma`).
- Un persona remplit le profil avec les compétences visées par le formateur et leurs prérequis directs, avec `unknown` toujours à 0 (`packages/schemas/src/apply-persona.ts`).
- `PrerequisiteGap` porte `competencyCode` et `learnerCount` (`apps/api/src/teaching-assistant/domain/prerequisite-gap.ts`).

## Options

**1. Seuil du niveau requis**

| Critère | **A. Seuil fixe à 2** | B. Seuil par prérequis | C. Seuil fixe, écart détaillé (absent / fragile) | D. Seuil choisi par le formateur |
|---|---|---|---|---|
| Principe | Acquis = niveau 2 ou 3 | `requiredLevel` sur chaque relation de prérequis | Comme A, niveaux 0 et 1 comptés à part | Réglage à chaque demande |
| Coût | Une constante du domaine | Schéma Zod, données, table, migration | Un champ de plus | Front, API, schéma |
| Justesse | Même seuil partout | La plus fine | Comme A, plus de nuance | Dépend du formateur |
| Explication au jury | « Savoir faire seul, pas seulement lire » | Plus de choses à justifier | Bonne | Faible |
| Demandé par un formateur | — | Non | Non | Non |

**2. Niveaux inconnus**

| Critère | a. Ignorés | b. Comptés comme écart | **c. Signalés à part** |
|---|---|---|---|
| Effet | Un prérequis non renseigné passe pour acquis | Fausses alertes | « X n'ont pas le prérequis, Y de niveau inconnu » |
| Honnêteté envers le formateur | Faible | Faible : on ne sait plus ce qui est sûr | Bonne |
| Coût | Aucun | Aucun | Un champ de plus dans `PrerequisiteGap` |

**3. Compétences à contrôler**

| Critère | **i. Le profil comme périmètre** | ii. Selon les supports trouvés | iii. Compétence visée dans la demande |
|---|---|---|---|
| Principe | Compétences du profil qui sont prérequis d'une autre compétence du profil | Prérequis des compétences visées par les sections retrouvées par le RAG | Le formateur choisit la compétence visée |
| Coût | Une fonction pure et une lecture de la relation | Jointure supports × compétences × profil | Front, API, schéma de la demande (n° 14 déjà livré) |
| Fiabilité | Dépend du profil, déjà centré sur la séance | Dépend de la qualité de la recherche | La plus explicite |
| Limite | Un prérequis absent du profil n'est pas contrôlé | Une mauvaise section crée de faux écarts | Change un écran livré |

## Décision

**Un prérequis est acquis à partir du niveau 2 ; un écart compte les apprenants aux niveaux 0 et 1, et compte à part ceux de niveau inconnu ; seules les compétences du profil de groupe qui sont prérequis d'une autre compétence du profil sont contrôlées.**

## Justification

1. **Le seuil 2 suit les descriptions de niveau.** Au niveau 1, l'apprenant lit et comprend. Au niveau 2, il fait seul. Une séance qui s'appuie sur un prérequis demande de savoir le faire. Une constante suffit, et aucun formateur interrogé n'a demandé de seuil par prérequis.
2. **Les inconnus ne sont ni un écart ni un acquis.** Les compter comme écart crée de fausses alertes. Les ignorer cache un risque. Les signaler à part dit la vérité, et le LLM peut proposer de vérifier ce prérequis en début de séance.
3. **Le profil est déjà centré sur la séance.** Le persona y met les compétences visées et leurs prérequis directs. La saisie à cocher reprend ces mêmes compétences. Contrôler le profil évite de dépendre de la recherche, et la détection reste une fonction pure, testable sans base ni RAG.
4. **Le coût tient dans un incrément.** Pas de nouvelle table, pas de migration, pas de changement d'écran.

## Conséquences

**Positives**

- Une règle simple, que le formateur et le jury comprennent en une phrase.
- La détection est une fonction pure du domaine, testée par des exemples chiffrés.
- Sans profil de groupe, aucun écart : la fiche reste standard ([ADR-0003](0003-sources-profil-groupe.md)).

**Négatives et risques**

- **Même seuil pour tous les prérequis.** Si un formateur juge qu'un prérequis « lu » (niveau 1) suffit pour certaines séances, il faudra un seuil par prérequis (option B), donc une révision de cet ADR.
- **Un prérequis absent du profil n'est pas contrôlé.** C'est voulu : on ne sait rien du groupe sur cette compétence. L'option iii (compétence visée dans la demande) pourra revenir avec le plan de cours (n° 15).
- **Seuls les prérequis directs entre compétences du profil sont vus.** Les prérequis indirects sont déjà laissés de côté par le persona.

## Règles d'implémentation

- **Constante du domaine** : `ACQUIRED_LEVEL = 2` dans `teaching-assistant/domain/`, avec un commentaire qui renvoie à cet ADR.
- **`PrerequisiteGap`** devient `{ competencyCode, learnerCount, unknownCount }`. `learnerCount` = niveaux `0` + `1`. `unknownCount` = `unknown`. Des nombres, jamais d'apprenant nommé (ADR-0003).
- **Fonction pure** `detectPrerequisiteGaps(competencies, prerequisites)` dans `domain/` : elle reçoit les niveaux du profil et les paires `(compétence, prérequis)`, et renvoie un écart pour chaque compétence du profil qui est prérequis d'une autre compétence du profil, quand `learnerCount ≥ 1` ou `unknownCount ≥ 1`. Elle ne lit ni la base ni le RAG.
- **Un prérequis entièrement inconnu** (`unknownCount` = taille du groupe) donne un écart avec `learnerCount = 0`. Le prompt l'écrit « niveau inconnu pour N apprenant(s) », sans parler d'écart.
- **Ordre stable** des écarts (par code de compétence), pour des prompts et des tests reproductibles.
- **Sans profil de groupe**, la liste est vide, sans lecture de la relation.
- **Le cas d'usage** obtient les paires `(compétence, prérequis)` limitées aux compétences du profil, puis appelle la fonction. Il ne lit pas la table `competency_prerequisites` lui-même : il passe par le service exporté du module `competencies` (prévu par `.claude/rules/architecture.md`, à créer au n° 13c s'il n'existe pas encore, en module simple).
- **Tests** : seuil (niveau 1 compté, niveau 2 non), inconnus comptés à part, prérequis entièrement inconnu, compétence non prérequise ignorée, profil sans écart, absence de profil.

## Liens

- [ADR-0003 — Sources du profil de groupe](0003-sources-profil-groupe.md) : profil optionnel, données agrégées, persona
- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : workflow commun qui reçoit les écarts
- [Découpage de la V1](../decoupage-v1.md) : n° 13c
- `docs/recap-copilote-pedagogique.md` : CA8, règle métier `PrerequisiteGap`
