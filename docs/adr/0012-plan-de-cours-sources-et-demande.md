# ADR-0012 — Plan de cours : sources par bloc de théorie, demande du formateur

- **Statut :** accepté
- **Date :** 2026-12-10
- **Révision :** 2026-12-10, après les relectures du n° 15 : activités imposées en valeurs fermées, demande incohérente refusée (400), théorie bornée par les jours (voir [Révision du 2026-12-10](#révision-du-2026-12-10))

## Contexte

Le n° 15 du [découpage](../decoupage-v1.md) branche le plan de cours sur le parcours commun des générations ([ADR-0006](0006-parcours-generation.md)) : génération, validation, au plus 3 corrections, fil conducteur (CA2, CA3). Le schéma, les règles du domaine et la boucle existent déjà. Deux manques bloquent l'incrément.

1. **Le plan ne cite aucune source.** L'ADR-0006 fixe `LessonPlanProposal = { storyline, days }`. Or CA2 demande un plan « avec les supports cités ». La règle métier du recap dit « un plan cite au moins un support, avec sa version ». `llm.md` (LLM09) exige des sources sur chaque génération, et une source inventée doit être corrigée (`UNKNOWN_SOURCE`). Sans sources, cette vérification et les tables de sources sont inutilisables pour le plan.
2. **La demande du formateur n'a pas de schéma.** CA2 parle de « X heures sur Y jours », mais `LessonPlanSettings` n'a pas de nombre de jours. Le sujet du plan, qui sert de requête à la recherche, n'est défini nulle part. CA3 demande un plan valide sans aucun paramètre, mais aucun défaut n'existe pour la durée de théorie ni pour le nombre de jours.

Faits vérifiés le 10/12/2026 dans le dépôt (aucune bibliothèque en jeu) :

- `LessonPlanProposalSchema` vaut `{ storyline, days }`. Un bloc `THEORY` porte `title`, `durationMin` et `notions` (`packages/schemas/src/lesson-plan.ts`).
- `LessonPlanSettingsSchema` porte `theoryDurationMin`, `dayLengthMin`, `maxTheoryBlockMin`, `breakEveryMin` et `imposedActivities`. La règle `THEORY_TOTAL` compare la théorie totale à `theoryDurationMin`.
- Les trois durées existent dans les préférences du formateur (`planPreferences`), toujours renseignées en base.
- La fiche méthode cite ses sources par section (`SECTION_SOURCE_MISSING`, `UNKNOWN_SOURCE` en `{ section }`) et reçoit 6 sections de supports.
- Le recap décrit la demande ainsi : la formation, « la notion à enseigner », le groupe s'il le souhaite, puis « durée, nombre de jours, activités souhaitées ». Le document importé (PDF) est réservé au support de cours.
- Une section indexée fait 512 tokens au plus ([ADR-0004](0004-canevas-et-decoupage-rag.md)).

## Options

**1. Où le plan cite ses sources**

| Critère | A. Au niveau du plan | **B. Par bloc de théorie** | C. Par bloc de théorie et de pratique |
|---|---|---|---|
| Principe | `sources` (au moins une) à la racine du plan | Chaque bloc `THEORY` cite au moins une section | B, plus des sources facultatives sur `PRACTICE` (un exercice des supports) |
| Traçabilité | On ne sait pas quelle notion vient de quelle section | Chaque notion enseignée est reliée à sa section | La plus fine |
| Cohérence avec la fiche méthode | Faible | Même logique que les sections de la fiche | Comme B |
| Coût | Le plus faible | Un champ sur un type de bloc | Deux champs, et des exercices à faire remonter par la recherche |

**2. La demande du formateur**

| Point | Retenu | Écarté | Raison |
|---|---|---|---|
| Nombre de jours | `dayCount` exact, de 1 à 5, règle `DAY_COUNT` | Un maximum de jours | « Sur Y jours » est une contrainte. 5 jours au plus pour borner la sortie (LLM10) |
| Sujet du plan | Notion en texte libre, comme la fiche méthode | Un module des supports | Le recap dit « la notion à enseigner ». Un module est trop large (« Angular » : 10 supports, environ 265 sections) |
| Sections données au LLM | 12, nombre fixe | 6 par jour, plafonné à 18 | Plus que les 6 de la fiche pour un plan de plusieurs jours ; un nombre fixe est plus simple à expliquer |
| « X heures » de CA2 | La théorie totale (`theoryDurationMin`) | Les heures totales | Déjà le choix du domaine (`THEORY_TOTAL`) : pratique, activités et pauses s'ajoutent |

## Décision

**Chaque bloc de théorie d'un plan cite au moins une section des supports fournis ; la demande du formateur porte la formation, une notion en texte libre, le groupe en option et des paramètres facultatifs dont un nombre de jours exact de 1 à 5, complétés par les préférences du formateur puis par des défauts.**

## Justification

1. **Une notion enseignée doit venir d'un support.** Le bloc de théorie est l'endroit où le plan affirme quelque chose sur le contenu. Le citer là rend chaque notion vérifiable, comme une section de fiche méthode. La règle du recap (« au moins un support ») en découle dès qu'un bloc de théorie existe.
2. **Une seule façon de citer dans Tandem.** Mêmes sources (`GenerationSource`), même vérification `UNKNOWN_SOURCE`, même règle « source manquante » positionnée. Le code commun (`checkUnknownSources`, tables de sources) sert sans changement.
3. **La pratique sans source reste possible.** Un exercice inventé pour le groupe n'affirme rien sur le contenu. L'option C pourra venir plus tard sans casser B.
4. **Le nombre de jours est une contrainte du formateur.** Une règle exacte se corrige dans la boucle comme les autres. Le plafond de 5 jours garde la réponse sous la limite d'un appel.
5. **La demande suit le recap et la fiche méthode.** Même forme de requête (une notion libre), même filtre par formation, même groupe optionnel ([ADR-0003](0003-sources-profil-groupe.md)).

## Conséquences

**Positives**

- Le plan entre dans le parcours commun sans exception : sources vérifiées, corrigées, enregistrées.
- Le formateur voit d'où vient chaque notion du plan.
- CA3 est couvert : une demande sans paramètre donne un plan valide.

**Négatives et risques**

- **Les défauts sont une hypothèse.** 1 jour et 150 min de théorie par jour (environ un tiers d'une journée de 7 h) ne viennent d'aucun formateur. À confirmer en entretien ; c'est un réglage, pas une règle.
- **12 sections pour 5 jours, c'est peu.** Si un plan de plusieurs jours cite toujours les mêmes sections, il faudra un nombre proportionnel aux jours.
- **Le LLM doit relier ses notions aux sections.** Un bloc de théorie sur une notion absente des extraits produira une correction `THEORY_SOURCE_MISSING` ou `UNKNOWN_SOURCE`, et peut-être une erreur restante.
- **Le schéma partagé change.** `LessonPlanProposal` et `LessonPlanSettings` évoluent ; aucune génération de type plan n'est encore enregistrée, donc aucune donnée à migrer.

## Règles d'implémentation

**Schémas (`packages/schemas`)**

- `TheoryBlockSchema` reçoit `sources: z.array(GenerationSourceSchema)`. Les autres blocs ne changent pas. Le nombre minimal est vérifié par le domaine, pas par Zod, pour être corrigé dans la boucle.
- `LessonPlanSettingsSchema` reçoit `dayCount`, entier de 1 à `MAX_PLAN_DAYS` (5).
- Nouveau `LessonPlanRequestSchema` : `trainingCode`, `notion` (même schéma que la notion de la fiche méthode), `groupId` facultatif, et facultatifs : `dayCount`, `theoryDurationMin`, `dayLengthMin`, `maxTheoryBlockMin`, `breakEveryMin`, `imposedActivities`. Pas de document importé.
- Nouveaux codes de règle dans l'union fermée : `THEORY_SOURCE_MISSING`, `DAY_COUNT`.

**Domaine (`teaching-assistant/domain/lesson-plan.ts`)**

- `DAY_COUNT` : le plan a exactement `settings.dayCount` jours. Position `{}`.
- `THEORY_SOURCE_MISSING` : un bloc `THEORY` sans source. Position `{ day, block }`.
- `UNKNOWN_SOURCE` : chaque source d'un bloc de théorie doit faire partie des extraits fournis, avec `checkUnknownSources` existant. Position `{ day, block }`.
- `validateLessonPlan` reçoit les sources fournies, comme la validation de la fiche méthode.

**Paramètres (`teaching-assistant/application`)**

- Défauts dans une constante nommée : `dayCount: 1`, `theoryDurationMin: 150 × dayCount`, `imposedActivities: []`. Les trois durées viennent des préférences du formateur.
- Ordre d'application : défauts < préférences du formateur < demande. `theoryDurationMin` par défaut se calcule sur le `dayCount` final. Le résultat est revalidé par `LessonPlanSettingsSchema` (une valeur fausse est un bug, pas une correction).
- Les paramètres appliqués sont enregistrés avec la génération et renvoyés au front (CA3 : visibles et modifiables).

**Contexte**

- Recherche de **12 sections** de la formation sur la notion, en version courante seulement, comme la fiche méthode. Pas de document importé, pas de fiche méthode.
- Le prompt demande de citer, dans chaque bloc de théorie, la source donnée par le code (`Pour citer : …`), hors de la balise `<document>`.

## Révision du 2026-12-10

### Contexte

La relecture de sécurité du n° 15 a relevé que les activités imposées sont du **texte libre sans limite**. Ce texte est envoyé au LLM (jusqu'à 4 fois avec les corrections) et enregistré dans `generations.settings`, que la purge du groupe ne vide pas. Un formateur peut y écrire un nom ou une donnée de santé (« atelier pour Julie D., dyslexique »). Cela contredit `security.md` (« valeurs fermées, jamais de texte libre ») et la ligne « n° 15 et 17 » du [découpage](../decoupage-v1.md). La règle `IMPOSED_ACTIVITY_MISSING` compare en plus des chaînes exactes : un texte libre rend sa vérification fragile.

La même relecture a montré deux écarts entre cet ADR et le code du n° 15c :

- la règle « une valeur fausse est un bug » ne vaut pas pour une demande du formateur : des valeurs justes une à une peuvent ne pas tenir ensemble avec ses préférences (un bloc de théorie plus long que sa journée) ;
- rien ne bornait la théorie totale par les jours : `{ dayCount: 1, theoryDurationMin: 100000 }` coûtait 4 appels au LLM pour un plan impossible.

Faits vérifiés le 10/12/2026 :

- Aucune liste d'activités n'existe dans `data/`, le recap ou le code. Le catalogue des fiches méthode compte 5 codes.
- Le SDK Anthropic 1.18.0 (`lib/transform-json-schema.js`) garde `enum` dans le schéma envoyé au modèle (sortie contrainte) ; il déplace en revanche `maxLength` dans la description, sans contrainte.

### Options

| Critère | **A. Liste fermée dans `packages/schemas`** | B. Codes du catalogue des fiches méthode | C. Texte libre borné |
|---|---|---|---|
| Principe | `ActivityCodeSchema`, environ 6 codes avec un libellé français | Une activité imposée est une fiche du catalogue, vérifiée en base | 5 activités au plus, 60 caractères, sans retour à la ligne |
| Données personnelles (LLM02, purge) | Impossibles | Impossibles | Toujours possibles |
| Sortie du LLM (`activityCode`) | Enum contraint par le modèle | Reste du texte : le catalogue évolue | Reste du texte |
| Ce que le LLM sait de l'activité | Code et libellé, écrits par le code | Il faudrait envoyer la fiche, encadrée | Le texte du formateur |
| Coût | Un schéma, le prompt, le domaine inchangé | Lecture en base, nouveau refus, fiche dans le prompt | Très petit |

B réutilise le catalogue, mais une fiche méthode décrit une façon d'enseigner une notion, pas une contrainte de planning ; le catalogue n'a ni brise-glace ni quiz de validation.

### Décision

**Les activités imposées sont des codes d'une liste fermée de `packages/schemas`, utilisée dans la demande, les paramètres et la sortie du LLM ; une demande incohérente avec les préférences du formateur est refusée (400), et la théorie totale ne dépasse pas la durée de toutes les journées.**

### Justification

1. **Le formateur coche, il n'écrit pas.** Même principe que le profil de groupe : aucune donnée personnelle ne peut entrer, ni dans le prompt ni en base.
2. **La sortie aussi est fermée.** L'enum est transmis au modèle par les sorties structurées : `activityCode` ne peut être qu'un code connu, sans risque de réponse rejetée.
3. **La règle `IMPOSED_ACTIVITY_MISSING` devient fiable** : elle compare deux codes.
4. **Une demande incohérente est une erreur du formateur, pas un bug.** Le refus arrive avant tout appel au LLM : aucun coût pour un plan impossible (LLM10).

### Conséquences

**Positives**

- Le texte libre disparaît des paramètres enregistrés : la ligne « n° 15 et 17 » du découpage est tranchée.
- Le front affiche une liste à cocher, avec les libellés de `packages/schemas`.

**Négatives et risques**

- **La liste est une hypothèse.** Elle ne vient d'aucun entretien : à confirmer avec les formateurs. Ajouter un code est une ligne, sans migration.
- Une activité absente de la liste ne peut pas être imposée en V1.

### Règles d'implémentation

- `packages/schemas` : `ActivityCodeSchema = z.enum([...])` avec les codes `QUIZ` (quiz de validation), `LIVE_CODING` (démonstration en direct), `PAIR_PROGRAMMING` (travail en binôme), `CODE_REVIEW` (revue de code en groupe), `KATA` (exercice court chronométré), `ICE_BREAKER` (brise-glace). Les codes et leurs libellés français vivent dans un fichier sans Zod, importable par le front (comme `limits.ts`).
- `imposedActivities` vaut `uniqueArray(ActivityCodeSchema)` dans `LessonPlanRequestSchema` et `LessonPlanSettingsSchema` (au plus un exemplaire de chaque code).
- `ActivityBlockSchema.activityCode` vaut `ActivityCodeSchema`.
- Le prompt donne chaque activité imposée avec son code et son libellé, écrits par le code.
- Règle d'implémentation « Paramètres » de cet ADR, remplacée : le résultat est revalidé par `LessonPlanSettingsSchema` ; s'il ne passe pas, la demande est refusée avec `INVALID_SETTINGS` (400), sans appel au LLM.
- `LessonPlanSettingsSchema` refuse `theoryDurationMin > dayCount × dayLengthMin`.

## Liens

- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : parcours commun, `UNKNOWN_SOURCE`, tables de sources ; règle « Plan » complétée par cet ADR
- [ADR-0003 — Sources du profil de groupe](0003-sources-profil-groupe.md) : profil optionnel
- [ADR-0004 — Canevas et découpage RAG](0004-canevas-et-decoupage-rag.md) : une section, 512 tokens au plus
- `docs/recap-copilote-pedagogique.md` : CA2, CA3, « Hiérarchie des paramètres d'un plan », règle « un plan cite au moins un support »
- [Découpage de la V1](../decoupage-v1.md) : n° 15
