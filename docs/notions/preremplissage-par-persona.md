# Préremplissage du profil de groupe par un persona

> Le calcul est implémenté et testé (`applyPersona`, dans `packages/schemas`). Les personas sont servis par l'API (`GET /group-personas`). L'écran qui appelle le calcul arrive au n° 16 du [découpage](../decoupage-v1.md).

## 1. Pourquoi

Pour adapter ses propositions, Tandem a besoin d'un **profil de groupe** : combien d'apprenants, leur expérience, leurs secteurs d'origine, leur niveau sur chaque compétence. Tout est **agrégé** : des effectifs par valeur, jamais une personne.

Le problème vient des entretiens :
- **saisir un profil prend du temps**, et c'est le premier frein à l'adoption (3 personnes sur 3) ;
- **le niveau n'est pas connu avant le démarrage** : il se découvre pendant les premières séances (3 sur 3) ;
- en revanche, le **parcours d'entrée** des apprenants (reconversion, jeune diplômé…) est connu dès le recrutement.

Un **persona** est un groupe type, défini par ce parcours d'entrée. Le formateur en choisit un, et le formulaire se remplit : il n'a plus qu'à ajuster. Sans préremplissage, il partirait d'un formulaire vide à chaque groupe.

## 2. À quoi il sert dans l'app

| Moment | Ce qui se passe | État |
|---|---|---|
| Démarrage de l'API | Les 5 personas de `data/personas.json` sont lus et validés par Zod ; un fichier invalide empêche l'API de démarrer | Fait |
| Création d'un profil | Le front lit `GET /group-personas` ; le formateur saisit la taille, choisit un persona et coche les compétences visées ; `applyPersona` remplit le formulaire | Calcul fait ; écran au n° 16 |
| Ajustement | Le formateur corrige ce qu'il veut, puis enregistre (`POST /learner-groups`) | Fait (route) |
| Enregistrement | L'API valide la saisie comme n'importe quelle autre ; la source enregistrée est `TRAINER` | Fait |

Les cinq personas, communs à toutes les formations ([ADR-0003, révision « personas »](../adr/0003-sources-profil-groupe.md#révision-du-2026-12-09--personas)) : **Débutant complet**, **Reconversion**, **Jeune diplômé** (suit la formation complète), **Renforcement** (vient apprendre une technologie précise) et **Groupe mixte**.

**Un persona n'est pas une source de données.** Il propose des valeurs ; ce qui est enregistré, c'est la saisie du formateur. Le persona n'est même pas mémorisé dans le profil.

## 3. Comment ça marche

Un persona ne connaît ni la formation, ni la taille du groupe, ni les compétences. Il contient seulement des **pourcentages** (des « parts ») :
- la répartition de l'expérience professionnelle (tranches 0-2, 3-5, 6-10, 11+ ans) ;
- la répartition des secteurs d'origine, ou rien quand le parcours ne dit rien des secteurs (reconversion, groupe mixte) ;
- deux répartitions de niveaux (de 0 à 3) : une pour les compétences **visées** par le formateur, une pour leurs **prérequis**.

Chaque répartition fait 100 au total. Le schéma Zod le vérifie.

`applyPersona(persona, taille, compétencesVisées, référentiel)` fait quatre choses :

1. **Convertir chaque répartition en effectifs** qui font exactement la taille du groupe, par la **méthode des plus forts restes** :
   - chaque part reçoit d'abord la partie entière de son effectif (par exemple 3,6 → 3) ;
   - il reste quelques apprenants à placer : ils vont un par un aux parts qui ont le plus grand reste après la virgule ;
   - en cas d'égalité, la première part de la liste l'emporte, donc le résultat est toujours le même.
2. **Protéger les minorités** : un secteur qui compte moins de 2 apprenants est versé dans « Autres » (`OTHER`). Seul dans sa catégorie, un apprenant serait reconnaissable.
3. **Ajouter les prérequis directs** : pour chaque compétence visée, le référentiel donne ses prérequis. Ceux qui ne sont pas eux-mêmes visés sont ajoutés avec les niveaux « prérequis ». On ne remonte pas plus loin dans la chaîne.
4. **Laisser au formateur le reste** : la formation, la participation et les soft skills ne sont pas préremplies. Les deviner à partir d'un parcours, ce serait un stéréotype.

## 4. Bibliothèque choisie et pourquoi

**Aucune bibliothèque** : environ 15 lignes de TypeScript pour l'arrondi ([apply-persona.ts](../../packages/schemas/src/apply-persona.ts)), dans `packages/schemas`, avec les schémas Zod qu'elles respectent.

- **Pas de dépendance pour 15 lignes** : le calcul est simple, et le dev doit pouvoir l'expliquer ligne par ligne.
- **Dans `packages/schemas`** : le front (qui préremplit) et les tests utilisent la même fonction. L'API n'en a pas besoin, puisqu'elle valide la saisie du formateur et non le persona.
- **La méthode des plus forts restes** (aussi appelée méthode de Hamilton) est la plus simple des méthodes qui garantissent une somme exacte. Elle sert aussi à répartir des sièges entre partis à la proportionnelle.

Décision : [ADR-0003, révision du 2026-12-09 : personas](../adr/0003-sources-profil-groupe.md#révision-du-2026-12-09--personas).

## 5. Exemple concret et simple

Un formateur Angular crée le profil d'un groupe de **12 apprenants**, choisit le persona **Renforcement** et coche une compétence visée : `DEV-ANGULAR-SIGNALS`. Les valeurs ci-dessous sont celles que renvoie le code actuel avec `data/personas.json` et `data/competencies.json`.

**Expérience** (parts du persona : 30, 30, 25, 15) :

| Tranche | Part | 12 × part | Partie entière | Reste | Effectif final |
|---|---|---|---|---|---|
| 0-2 ans | 30 % | 3,6 | 3 | 0,6 | **4** (2ᵉ plus grand reste) |
| 3-5 ans | 30 % | 3,6 | 3 | 0,6 | 3 (à égalité, mais après 0-2) |
| 6-10 ans | 25 % | 3,0 | 3 | 0 | 3 |
| 11+ ans | 15 % | 1,8 | 1 | 0,8 | **2** (plus grand reste) |
| **Total** | 100 % | | 10 | 2 apprenants à placer | **12** |

Avec un simple `Math.round`, on aurait obtenu 4 + 4 + 3 + 2 = **13** apprenants pour un groupe de 12. Le profil aurait été refusé à l'enregistrement : la somme des effectifs doit égaler la taille.

**Secteurs** (IT 80 %, Autres 20 %) : 9,6 et 2,4 donnent **IT 10** et **Autres 2**.

**Compétences** : `DEV-ANGULAR-SIGNALS` a deux prérequis directs dans le référentiel, `DEV-FUNCTIONS` et `DEV-ARRAYS`. `DEV-LOOPS` est un prérequis de `DEV-ARRAYS`, donc indirect : il n'est pas ajouté.

| Compétence | Rôle | Niveau 0 | Niveau 1 | Niveau 2 | Niveau 3 |
|---|---|---|---|---|---|
| `DEV-ANGULAR-SIGNALS` | visée | 7 | 4 | 1 | 0 |
| `DEV-FUNCTIONS` | prérequis | 0 | 1 | 5 | 6 |
| `DEV-ARRAYS` | prérequis | 0 | 1 | 5 | 6 |

On lit bien le parcours « Renforcement » : les prérequis sont acquis, la compétence visée est à apprendre.

**Un secteur minoritaire** (cas des tests) : 10 apprenants, 85 % sans expérience et 15 % IT. Cela donne 9 et 1. Le seul apprenant IT serait reconnaissable : il passe dans « Autres » (`NO_EXPERIENCE` 9, `OTHER` 1).

## 6. Schéma

```mermaid
flowchart TD
    P["Persona (data/personas.json)<br/>parts en % : expérience, secteurs,<br/>niveaux visées / prérequis"] --> A
    T["Saisie du formateur :<br/>taille du groupe, compétences visées"] --> A
    R["Référentiel :<br/>prérequis de chaque compétence"] --> A
    A["applyPersona<br/>(packages/schemas)"] --> C1["1. Parts → effectifs<br/>plus forts restes, somme = taille"]
    C1 --> C2["2. Secteur de moins de 2 → OTHER"]
    C2 --> C3["3. Visées + prérequis directs"]
    C3 --> F["Formulaire prérempli<br/>(participation, soft skills : vides)"]
    F --> J["Le formateur ajuste"]
    J --> S["POST /learner-groups<br/>validé par Zod, source TRAINER"]
```

## 7. Dans le code

| Fichier | Rôle |
|---|---|
| [apply-persona.ts](../../packages/schemas/src/apply-persona.ts) | `toCounts` (plus forts restes) et `applyPersona` |
| [apply-persona.test.ts](../../packages/schemas/src/apply-persona.test.ts) | Arrondi, égalités, minorités, prérequis directs ; un test vérifie que le résultat complété est valide pour toutes les tailles de 5 à 50 |
| [group-profile.ts](../../packages/schemas/src/group-profile.ts) | `GroupPersonaSchema` (parts qui font 100) et `GroupDescriptionSchema` (ce que l'API accepte) |
| [personas.json](../../data/personas.json) | Les 5 personas, données fictives |
| [group-personas.service.ts](../../apps/api/src/learner-groups/group-personas.service.ts) | Lit et valide les personas au démarrage de l'API |

**Questions probables du jury :**

- **« Pourquoi pas un simple `Math.round` ? »** Arrondir chaque part séparément ne garantit pas la somme : dans l'exemple, on obtient 13 apprenants pour 12. La méthode des plus forts restes garantit une somme exacte, et l'API refuserait un profil dont les effectifs ne font pas la taille du groupe.
- **« Pourquoi calculer en entiers ? »** En JavaScript, `29 / 100 * 100` vaut `28.999999999999996`, et sa partie entière vaut 28 au lieu de 29. Le code multiplie d'abord (`share * size`), puis prend le quotient et le reste de la division par 100 : que des entiers, donc pas d'erreur d'arrondi.
- **« Pourquoi ce n'est pas l'API qui préremplit ? »** Le persona n'est pas une source de données : il propose, le formateur décide. L'API reçoit et valide la saisie finale, comme si le formateur avait tout tapé. La fonction est dans `packages/schemas` pour que le front et les tests utilisent exactement le même calcul.
- **« Pourquoi seulement les prérequis directs ? »** Les prérequis indirects ramèneraient toute la chaîne, jusqu'à la première compétence de la formation (`DEV-VARIABLES`). Le formulaire serait long, et ces lointains prérequis sont rarement la cause des difficultés sur la compétence visée.
- **« Un persona, ce n'est pas un stéréotype ? »** C'est le risque, et il est noté dans l'ADR. D'où trois choix : les personas décrivent un parcours d'entrée, pas un comportement ; la participation et les soft skills ne sont pas préremplies ; et tout reste modifiable avant l'enregistrement.

## 8. Limites

- **Ce sont des estimations.** Les niveaux préremplis sont une hypothèse tirée du parcours, pas une mesure. Le formateur doit les corriger après les premières séances (le profil est versionné pour ça).
- **Des effectifs de 1 restent possibles** sur les tranches d'expérience et les niveaux : ce sont la répartition du groupe, sans seuil, comme le veut le schéma. Plusieurs effectifs de 1 croisés (« 11 ans et plus : 1 » et « niveau 3 : 1 ») pourraient décrire une personne. C'est un point relevé par l'audit de sécurité, encore à trancher.
- **Le paradoxe de l'Alabama.** Avec la méthode des plus forts restes, ajouter un apprenant au groupe peut, dans de rares cas, faire perdre une unité à une catégorie. Ici, l'effet est d'un apprenant au plus, et le formateur ajuste de toute façon.
- **Cinq personas fixes en V1.** Les personas personnalisés par le formateur (CA27, bonus) sont à revoir : un profil est en effectifs, un persona en parts.
- **Pas encore d'écran** : le calcul attend le formulaire du profil (n° 16).
