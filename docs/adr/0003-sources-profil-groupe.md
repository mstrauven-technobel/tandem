# ADR-0003 — Sources du profil de groupe

- **Statut :** accepté
- **Date :** 2026-11-30
- **Révision :** 2026-12-04, profil optionnel pour toutes les générations, import du questionnaire apprenant en V1, questionnaire commanditaire en V2 (voir [Révision du 2026-12-04](#révision-du-2026-12-04))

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
- **Le persona n'est pas une source.** Il préremplit le formulaire ; ce qui est enregistré est la saisie du formateur (`"TRAINER"`). On peut garder `presetId` à titre indicatif.
- **Un persona a le même schéma Zod** que la partie descriptive de `GroupProfile`, sans `groupId`. Les personas V1 sont des données fictives (2 à 4 profils contrastés). Les personas personnalisés par le formateur sont un bonus.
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

## Liens

- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : table des générations, profil optionnel
- [Synthèse des entretiens](../entretiens/synthese.md)
- [Récapitulatif du projet](../recap-copilote-pedagogique.md) : sections « Données », « Modèle de données et RGPD », « Ports prévus », cas d'usage CA4, CA18 et CA20
- [ADR-0001 — SDK d'accès au LLM](0001-choix-sdk-llm.md) : même règle « un port = un remplacement prévu »
