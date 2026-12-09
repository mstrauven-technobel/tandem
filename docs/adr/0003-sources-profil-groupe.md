# ADR-0003 — Sources du profil de groupe

- **Statut :** accepté
- **Date :** 2026-11-30
- **Révision :** 2026-12-04, profil optionnel pour toutes les générations, import du questionnaire apprenant en V1, questionnaire commanditaire en V2 (voir [Révision du 2026-12-04](#révision-du-2026-12-04)) ; 2026-12-09, questionnaire apprenant basique et banque de questions en V2, test technique confirmé pour certaines formations (voir [Révision du 2026-12-09](#révision-du-2026-12-09)) ; 2026-12-09, personas communs à toutes les formations, définis par le parcours d'entrée (voir [Révision du 2026-12-09 : personas](#révision-du-2026-12-09--personas)) ; 2026-12-09, import du questionnaire apprenant reporté en V2, port `GroupProfileSource` reporté en V2 (voir [Révision du 2026-12-09 : périmètre de la V1](#révision-du-2026-12-09--périmètre-de-la-v1))

## Contexte

Le profil de groupe (`GroupProfile`) est le point de départ de Tandem : méthodes, plans et écarts de prérequis en dépendent. Il est agrégé, en valeurs fermées, sans donnée nominative.

Le récapitulatif prévoyait trois sources : la **saisie du formateur** (V1), puis l'**import de résultats de test** (CA18) et l'**extraction locale des CV** (CA20) en V2, avec la priorité formateur > test > CV.

Les [entretiens du 30/11/2026](../entretiens/synthese.md) (2 formateurs externes, 1 coach) remettent cette hypothèse en question :

- le niveau du groupe n'est **pas connu avant le démarrage**, il se découvre en cours de route (3 sur 3) ;
- les tests de recrutement sont **psychotechniques** (maths, français, logique), pas des tests sur le référentiel ;
- les entretiens de recrutement ne sont pas formalisés, et leur contenu **reste dans l'équipe accompagnement** ;
- le **coût de saisie** est le principal frein à l'adoption (3 sur 3) ;
- deux idées sont venues des personnes interrogées : un **questionnaire rempli par les apprenants** (E1, jugé pertinent par E3) et des **personas de groupe prédéfinis** (E2).

## Options

| Critère | A. Persona + saisie + import du questionnaire en V1 | **B. Persona + saisie en V1, import du questionnaire en bonus** | C. Saisie seule |
|---|---|---|---|
| Sources en V1 | Persona, saisie à cocher, import du questionnaire | Persona (préremplissage), saisie à cocher ; questionnaire fourni comme modèle | Saisie à cocher |
| Import du questionnaire | V1 | Bonus V1, sinon V2 | V2 |
| Résultats de test | V2 | V2, si un test technique existe | V2 |
| CV | Abandonné | Abandonné | Abandonné |
| Coût de saisie | Faible | Faible | Moyen (le frein relevé dans les 3 entretiens) |
| Risque sur un projet de 2 semaines | Élevé : l'import est un incrément complet | Faible | Très faible |
| Données individuelles traitées | Dès la V1 (fichier de réponses) | À partir du bonus | Aucune |
| Réponse aux entretiens | Complète | Complète, avec une démo sûre | Partielle |

## Décision

**Le profil de groupe se construit en V1 par un persona prédéfini qui préremplit une saisie courte à cocher, modifiable à tout moment ; le questionnaire apprenant est fourni comme modèle en V1 et importé en bonus ou en V2 ; les résultats de test sont importés en V2 s'il existe un test technique ; le CV est abandonné.**

## Justification

1. **Le coût de saisie est le frein commun aux trois entretiens.** Un persona transforme la création du profil en « choisir, puis ajuster ».
2. **Le CV n'apporte rien et coûte cher.** C'est la donnée la plus sensible du projet. Il imposait un changement de finalité (recrutement → pédagogie) que Technobel ne pratique pas, et un petit modèle local d'extraction.
3. **Le questionnaire est collecté pour la pédagogie.** Il n'y a pas de changement de finalité, et les apprenants peuvent être informés dans le questionnaire lui-même.
4. **Le profil doit pouvoir évoluer.** Les formateurs découvrent le niveau pendant les premières séances.
5. **Deux semaines.** Le persona et la saisie utilisent le même formulaire. L'import du questionnaire (correspondance des réponses, agrégation, seuil, fusion) est un incrément complet : il passe en bonus pour garantir une démo terminée.
6. **Le port `GroupProfileSource` reste justifié** (règle « un port = un remplacement prévu ») : la saisie en V1, l'import du questionnaire et l'import des résultats de test ensuite.

## Conséquences

**Positives**

- Saisie réduite à quelques clics.
- Le traitement le plus sensible au regard du RGPD (le CV) disparaît, ainsi que le port `PersonalDataFilter` et le modèle local prévu en V2.
- La démo raconte l'histoire des entretiens : le persona, l'ajustement, puis la mise à jour du profil en cours de formation.

**Négatives et risques**

- **Les personas sont des stéréotypes.** Un persona mal choisi biaise les suggestions si le formateur ne l'ajuste pas. Le formulaire doit montrer clairement que le profil est modifiable.
- **Le questionnaire est auto-déclaré**, donc moins fiable qu'un test. Il passe en dernier dans la priorité des sources.
- **Le fichier importé contient des réponses individuelles**, même sans nom. Il demande les mêmes protections que l'ancien import de CV (voir les règles ci-dessous).
- **L'import de test peut ne jamais servir** si aucun test technique n'existe. CA18 devient conditionnel.
- **Un profil modifié rend les plans existants moins justes.** D'où le versionnement du profil.

## Règles d'implémentation

- **Sources du profil :** `GroupProfile.sources` vaut `("TRAINER" | "TEST" | "QUESTIONNAIRE")[]`. La valeur `"CV"` n'existe plus.
- **Le persona n'est pas une source.** Il préremplit le formulaire ; ce qui est enregistré est la saisie du formateur (`"TRAINER"`). ~~On peut garder `presetId` à titre indicatif.~~ *Retiré par la [révision du 2026-12-09 : personas](#révision-du-2026-12-09--personas).*
- ~~**Un persona a le même schéma Zod** que la partie descriptive de `GroupProfile`, sans `groupId`. Les personas V1 sont des données fictives (2 à 4 profils contrastés).~~ *Remplacé par la [révision du 2026-12-09 : personas](#révision-du-2026-12-09--personas) : cinq personas communs à toutes les formations, en proportions.* Les personas personnalisés par le formateur sont un bonus.
- **Saisie :** listes de choix fermées uniquement, aucun champ libre (règle existante).
- **Priorité en cas de contradiction :** formateur > test > questionnaire. La fusion est une règle du domaine (`GroupProfile`), testée unitairement.
- **Versionnement :** `GroupProfile.version` augmente à chaque modification. `LessonPlan` stocke la version du profil utilisée, et l'interface signale « profil modifié depuis ce plan », sur le modèle des versions de supports.
- **Port `GroupProfileSource` :** adaptateur V1 `ManualGroupProfileSource`. Adaptateurs prévus : import du questionnaire (bonus ou V2), import des résultats de test (V2, conditionnel).
- **Import du questionnaire (bonus ou V2) :**
  - traitement en mémoire, fichier jamais écrit sur disque ni journalisé ;
  - seules les colonnes des questions connues sont lues ; les autres (nom, e-mail, horodatage) sont ignorées ;
  - seuil des minorités appliqué (moins de 2 personnes → « autres ») ;
  - aucune réponse individuelle stockée, seul l'agrégat est enregistré.
- **Modèle de questionnaire :** questions fermées, correspondant aux codes du référentiel et aux valeurs du profil. Un en-tête informe les apprenants de l'usage des réponses. Pas de questions sur les « styles d'apprentissage » (théorie réfutée).
- **À vérifier lors de l'implémentation de l'import :** si le questionnaire passe par Microsoft Forms sur le compte Technobel, l'option qui enregistre le nom des répondants doit être désactivée.

## Révision du 2026-12-04

La décision d'origine tient : persona qui préremplit une saisie à cocher, priorité formateur > test > questionnaire, CV abandonné. Le périmètre de la V1 change (nouvelles générations : capsule, exercices, méthode autonome ; voir [ADR-0006](0006-parcours-generation.md)) et ajuste trois points.

| Point | Avant | Après | Pourquoi |
|---|---|---|---|
| Profil de groupe | Point de départ de toute proposition | **Optionnel pour toutes les générations** : sans groupe, la proposition est standard | Un formateur peut préparer une capsule ou des exercices avant de connaître son groupe (le niveau se découvre en cours de route, entretiens) |
| Import du questionnaire apprenant | Bonus, sinon V2 | **V1** | Il fait partie des trois façons de décrire un groupe demandées pour la V1 |
| Questionnaire commanditaire | Absent | **V2** | Nouvelle source : ses données (attentes, objectifs du commanditaire) et sa place dans la priorité des sources sont à définir en V2 |

**Règles d'implémentation ajoutées**

- **Sans groupe :** `groupId` et `groupProfileVersion` valent `null`, la détection des écarts de prérequis renvoie une liste vide, et le prompt indique « aucun profil : proposition standard ». La règle « version du profil obligatoire dès qu'un groupe est renseigné » ne change pas.
- **Stockage de la version du profil :** la règle « `LessonPlan` stocke la version du profil » s'applique désormais à la table des générations (`Generation`, [ADR-0006](0006-parcours-generation.md)).
- **Import du questionnaire en V1 :** les règles d'import ci-dessus (traitement en mémoire, colonnes connues seulement, seuil des minorités, aucun stockage individuel) s'appliquent sans changement. L'adaptateur d'import du port `GroupProfileSource` passe en V1.
- **Questionnaire commanditaire (V2) :** un nouvel adaptateur de `GroupProfileSource` et une nouvelle valeur de `GroupProfileSourceKind`, décidés par une révision de cet ADR le moment venu.

## Révision du 2026-12-09

La seconde vague d'entretiens (03 au 08/12/2026, voir la [synthèse](../entretiens/synthese.md)) confirme la décision et l'ajuste sur deux points.

**1. Le questionnaire apprenant reste basique.** E6 (coach) est contre un questionnaire où l'apprenant note ses difficultés, de peur qu'il en attende ensuite trop des coachs et des formateurs. De plus, une question sur un trouble d'apprentissage ou un handicap (dyslexie, par exemple) touche à une **donnée de santé**, interdite en principe par l'article 9 du RGPD.

| Point | Avant | Après |
|---|---|---|
| Contenu du questionnaire (V1) | Questions fermées reliées au référentiel et au profil | Idem, **limité aux connaissances et aux attentes**, sans question sur les difficultés personnelles |
| Modification du questionnaire | Non prévue | **V2** : le formateur ou le coach compose son questionnaire à partir d'une **banque de questions fermées validées** |

Pourquoi une banque plutôt qu'une édition libre : chaque question de la banque est déjà reliée à une valeur du profil, donc l'import continue de fonctionner. Et aucune question sensible ne peut y entrer.

**2. Un test technique existe pour certaines formations.** E6 cite une étude de cas pour BA et un test technique de base pour l'administration et la cybersécurité. La condition de l'import des résultats de test (V2) est donc remplie pour ces formations. Il reste à savoir sous quelle forme Technobel obtient ces résultats. Le risque « l'import de test peut ne jamais servir » diminue, sans disparaître.

**Règles d'implémentation ajoutées**

- **Questions interdites dans le questionnaire :** santé, handicap, troubles d'apprentissage, difficultés personnelles. Cette liste est vérifiée en relecture du modèle (V1), puis à l'entrée de chaque question dans la banque (V2).
- **En-tête du questionnaire :** il précise que les réponses servent à **adapter le cours au groupe**, qu'elles sont agrégées et qu'elles ne donnent lieu à **aucun suivi individuel**. Cette règle répond à la crainte d'E6 sur les attentes des apprenants.
- **Banque de questions (V2) :** chaque question porte le code de la valeur du profil à laquelle elle est reliée. Une question sans code ne peut pas être ajoutée. Le schéma de la banque sera décidé par une révision de cet ADR le moment venu.

## Révision du 2026-12-09 : personas

La décision tient : un persona préremplit une saisie à cocher, ce n'est pas une source. Ce qui change, c'est **ce que décrit un persona** et **comment il préremplit** le profil.

### Contexte

Les trois premiers personas (`data/personas.json`) étaient des profils complets, liés à une formation. À la relecture, quatre problèmes :

- **Taille fixe.** Un persona de 12 apprenants oblige un formateur qui en a 8 à refaire toutes les répartitions. On perd le « choisir, puis ajuster » (justification n° 1).
- **Compétences figées.** Les personas DEV ne décrivaient que 2 compétences sur 15, toutes deux au début de la formation. Un formateur Angular partait d'un profil qui ne parlait pas de ce qu'il enseigne.
- **Stéréotypes.** Les noms liaient un public à un comportement (« reconversion » donnait un groupe discret, « jeunes » un groupe participatif), alors que ce risque est noté plus haut.
- **Un niveau que personne ne connaît.** Les personas partaient d'un niveau. Or, selon les entretiens, le niveau n'est **pas connu avant le démarrage** (3 sur 3). En revanche, le **parcours d'entrée** des apprenants est connu dès le recrutement.

### Options

| Critère | **A. Personas communs à toutes les formations, définis par le parcours d'entrée ; proportions et niveaux « visées / prérequis »** | B. Parcours d'entrée, mais des personas par formation (schéma actuel) | C. Schéma actuel, personas réécrits | D. Persona sans niveaux (expérience et secteurs seulement) |
|---|---|---|---|---|
| Taille du groupe | Ramenée à la taille réelle | Fixe | Fixe | Ramenée à la taille réelle |
| Compétences préremplies | Celles que le formateur enseigne, et leurs prérequis directs | Figées par persona | Figées | Aucune (`unknown`) |
| Écarts de prérequis dès la création | Oui (estimés) | Oui | Sur les compétences figées seulement | Non |
| Personas à écrire | 5 au total | 5 par formation (voire par module) | 3 | 5 |
| Code | Schéma et une fonction pure de préremplissage | Peu | Aucun | Schéma et arrondi |
| Explication au jury | Une fonction pure à expliquer | Simple | Simple | Simple |

### Décision

**Un persona décrit le parcours d'entrée d'un groupe, commun à toutes les formations (débutant complet, reconversion, jeune diplômé, renforcement, groupe mixte) ; il préremplit le profil en proportions ramenées à la taille réelle du groupe, et en niveaux estimés pour les compétences visées par le formateur et leurs prérequis directs ; il ne préremplit ni la participation ni les soft skills ; `presetId` est retiré.**

### Justification

1. **Le parcours d'entrée est connu avant le démarrage, pas le niveau.** Le persona part de ce que le formateur sait au moment de créer le profil.
2. **Des proportions plutôt que des effectifs.** Le formateur saisit la taille, le persona remplit le reste. On retrouve le « choisir, puis ajuster ».
3. **Des niveaux par rôle, pas par compétence.** Un persona ne connaît pas les compétences d'une formation. Il dit seulement comment le groupe se situe sur les compétences **visées** (ce qu'on lui enseigne) et sur leurs **prérequis** (ce qu'il doit déjà savoir), les deux rôles de `MaterialCompetencyKind`. Le référentiel (`prerequisites`) permet de déduire les prérequis sans saisie supplémentaire. C'est ce qui distingue le renforcement : prérequis acquis, compétences visées à apprendre.
4. **Des noms de situation, pas de comportement.** La participation et les soft skills ne se devinent pas à partir d'un parcours : les préremplir ramènerait le stéréotype.
5. **Le persona n'est pas une source**, donc `presetId` n'a pas d'usage. Rien ne le lit (ni le prompt, ni l'interface, ni une statistique), et il reste vrai même quand le formateur a tout modifié. Le retirer supprime une vérification, un code d'erreur et une colonne.
6. **Cinq personas pour toutes les formations**, au lieu de personas à écrire pour chaque formation (option B). Le groupe mixte permet de montrer en démo les fiches méthode adaptées aux groupes hétérogènes.

### Les cinq personas

Ce tableau décrit chaque persona sans chiffres. Les proportions exactes sont des données fictives de `data/personas.json`.

| Persona | Expérience professionnelle | Prérequis | Compétences visées | Secteurs préremplis |
|---|---|---|---|---|
| Débutant complet | Peu ou pas | Faibles | Faibles | `NO_EXPERIENCE` en majorité |
| Reconversion | Oui, souvent longue | Faibles | Faibles | Aucun : le formateur les saisit |
| Jeune diplômé : suit la **formation complète** | Peu ou pas | Acquis en partie | Débutants à moyens | `NO_EXPERIENCE` en majorité |
| Renforcement : vient apprendre **une technologie précise** | Variable | Acquis | Faibles | `IT` en majorité |
| Groupe mixte | Très variable | Très dispersés | Très dispersés | Aucun : le formateur les saisit |

Pour choisir entre jeune diplômé et renforcement, on regarde le sujet : la formation complète ou une technologie précise.

### Conséquences

**Positives**

- La création d'un profil devient : taille, persona, compétences visées, puis ajustement.
- Les mêmes personas servent pour DEV, NET et toute formation ajoutée plus tard.
- Les noms ne portent plus de stéréotype de comportement.
- Moins de code dans l'API : plus de `presetId` ni de vérification par formation.

**Négatives et risques**

- **Les niveaux restent des estimations.** Le formulaire affiche « niveaux estimés à partir du parcours, à ajuster ».
- **L'arrondi** est une règle de plus à expliquer et à tester.
- **Un profil prérempli peut être incomplet** (secteurs d'une reconversion) : il est validé, comme toute saisie, à l'enregistrement.
- **Les personas personnalisés (CA27, bonus)** ne s'obtiennent plus en copiant un profil : un profil a des effectifs, un persona des proportions. CA27 sera à revoir s'il est réalisé.

### Règles d'implémentation

- **Schéma `GroupPersona`** (`packages/schemas`) : `id`, `name`, `summary` (inchangés), puis :
  - `experience` : liste de `{ range, share }` ;
  - `backgrounds` : liste de `{ sector, share }`, vide si le parcours ne dit rien des secteurs ;
  - `levels.target` et `levels.prerequisites` : chacun une répartition `{ '0', '1', '2', '3' }` ;
  - une part (`share`) est un pourcentage entier, et chaque répartition fait 100 au total ;
  - **aucun** champ `trainingCode`, `size`, `participation`, `softSkills` ni code de compétence.
- **Préremplissage** : une fonction pure `applyPersona(persona, size, targetCodes, competencies)` dans `packages/schemas`, appelée par le front. L'API ne l'appelle pas : elle reçoit et valide la saisie du formateur, comme avant.
  - **Arrondi** par la méthode des plus forts restes : chaque répartition fait exactement `size` au total. En cas d'égalité, l'ordre du persona décide, pour que le résultat soit toujours le même.
  - **Seuil des minorités** : un secteur (autre que `OTHER`) qui tombe sous `MINORITY_THRESHOLD` passe dans `OTHER`. Pas de seuil sur l'expérience ni sur les niveaux, comme dans `GroupDescriptionSchema`.
  - **Compétences** : chaque code de `targetCodes` reçoit la répartition `target`. Leurs **prérequis directs** qui ne sont pas visés reçoivent la répartition `prerequisites`. Les prérequis indirects ne sont pas ajoutés.
  - Le niveau `unknown` vaut 0. La participation et les soft skills ne sont pas préremplies.
  - Tests unitaires : arrondi (somme égale à la taille), égalités, passage d'un secteur dans `OTHER`, prérequis directs seulement, compétence à la fois visée et prérequise (elle reste visée).
- **`data/personas.json`** contient les cinq personas ci-dessus, validés par le schéma au démarrage de l'API et à l'amorçage, comme aujourd'hui.
- **`presetId` est retiré** : des schémas (`GroupProfile`, `NewLearnerGroup`, `GroupProfileUpdate`), de la table (migration), de l'API (`checkPreset`, `UNKNOWN_PRESET`, `existsForTraining`) et du recap.
- **Le formulaire** indique que les niveaux sont estimés et que le profil reste modifiable (risque « les personas sont des stéréotypes »).

## Révision du 2026-12-09 : périmètre de la V1

### Contexte

La V1 est recentrée sur ce que Claude utilisé seul ne fait pas : le profil du groupe, l'aisance du formateur et des générations vérifiées par le code. Le concurrent réel de Tandem est Claude lui-même (E3), et le premier frein cité est le temps de saisie (E1, E2, E3).

L'import du questionnaire apprenant (CA26) avait été avancé en V1 le 2026-12-04. Depuis, E6 s'y oppose (crainte d'attentes trop fortes des apprenants), et l'import reste un incrément complet : correspondance des colonnes, agrégation avec seuil, fusion des sources, fichier de réponses individuelles à protéger.

### Options

| Critère | A. Import du questionnaire en V1 (décision du 2026-12-04) | **B. Import en V2** |
|---|---|---|
| Sources du profil en V1 | Persona, saisie à cocher, questionnaire | Persona, saisie à cocher |
| Réponses individuelles traitées en V1 | Oui (fichier importé) | Aucune |
| Coût en V1 | Un incrément, un écran et des règles RGPD | Aucun |
| Port `GroupProfileSource` | Deux adaptateurs en V1 | Aucun adaptateur à remplacer en V1 : le port arrive en V2 |
| Avis des entretiens | Demandé par E1 et E5, contesté par E6 | Le persona répond déjà au frein « coût de saisie » |

### Décision

**L'import du questionnaire apprenant (CA26) repasse en V2. En V1, le profil vient du persona et de la saisie à cocher du formateur, seule source enregistrée (`TRAINER`). Le port `GroupProfileSource` arrive en V2 avec l'import du questionnaire, et `learner-groups` reste un module simple en V1.**

### Justification

1. **Le persona suffit à montrer l'idée.** Il répond au frein commun (le temps de saisie) sans traiter de donnée individuelle.
2. **Le traitement le plus sensible de la V1 disparaît.** Le fichier de réponses individuelles n'existe plus en V1.
3. **Règle « un port = un remplacement prévu ».** Avec une seule source en V1, le port n'aurait rien à remplacer. Il arrive avec son second adaptateur, comme le prévoyait déjà le découpage de la V1.
4. **Le temps libéré va au cœur** : la fiche méthode, le plan et le support de cours généré ([ADR-0010](0010-generation-support-de-cours.md)).

### Conséquences

**Positives**

- Un incrément et un écran de moins. Aucune donnée individuelle traitée en V1.
- `learner-groups` reste un module simple (contrôleur, service, Prisma), plus facile à expliquer.

**Négatives et risques**

- La demande d'E1 et d'E5 n'est pas servie en V1. Elle est présentée au jury comme une étape de la feuille de route.
- Le profil reste une estimation du formateur jusqu'à la V2.

### Règles d'implémentation

- **Sources en V1 :** `GroupProfile.sources` vaut toujours `["TRAINER"]`. Les valeurs `TEST` et `QUESTIONNAIRE` restent dans le schéma, prêtes pour la V2.
- **Pas de port en V1 :** aucun `GroupProfileSource`, aucun `ManualGroupProfileSource`. Le service de `learner-groups` enregistre la saisie validée par Zod, comme aujourd'hui.
- **La fusion des sources** (formateur > test > questionnaire) n'est pas écrite en V1. Elle arrive avec le second adaptateur.
- **Les règles sur le contenu du questionnaire** ([révision du 2026-12-09](#révision-du-2026-12-09)) et sur son import ([décision d'origine](#règles-dimplémentation)) restent valables pour la V2, sans changement.

## Liens

- [ADR-0010 — Génération d'un support de cours](0010-generation-support-de-cours.md) : révision du périmètre de la V1
- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : table des générations, profil optionnel
- [Synthèse des entretiens](../entretiens/synthese.md)
- [Récapitulatif du projet](../recap-copilote-pedagogique.md) : sections « Données », « Modèle de données et RGPD », « Ports prévus », cas d'usage CA4, CA18 et CA20
- [ADR-0001 — SDK d'accès au LLM](0001-choix-sdk-llm.md) : même règle « un port = un remplacement prévu »
