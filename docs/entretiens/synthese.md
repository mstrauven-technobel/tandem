# Synthèse des entretiens utilisateurs

- **Dates :** première vague le 30/11/2026 (E1 à E3), seconde vague du 03/12 au 08/12/2026 (E4 à E6).
- **Statut :** la première vague a conduit à l'[ADR-0001](../adr/0001-choix-sdk-llm.md) et à l'[ADR-0003](../adr/0003-sources-profil-groupe.md). Les impacts de la seconde vague sont des **propositions** à challenger avant toute mise à jour d'ADR.
- **Sources :**
  - première vague : [formateur, E1](guide-entretien-formateur.docx), [formateur, E2](guide-entretien-formateur%20-%202.docx), [coach, E3](guide-entretien-coach.docx) ;
  - seconde vague : [formateur, E4](guide-entretien-formateur%20-%203.docx), [formateur, E5](guide-entretien-formateur%20-%204.docx), [coach, E6](guide-entretien-coach%20-%202.docx).

## Objectif

Vérifier les hypothèses du [récapitulatif](../recap-copilote-pedagogique.md) à partir de la pratique réelle, avant de figer la V1. Les questions portaient sur des **faits passés** (« racontez-moi la dernière fois que… »), pas sur des intentions.

## Personnes interrogées

| | Profil | Statut | Activité de formation | Matières |
|---|---|---|---|---|
| **E1** — M.G. | Formatrice, 9 ans d'expérience | Externe | Principale (80 % formation, 10 % préparation, 10 % conseil) | BA, gestion de projet, gouvernance des données, Scrum, IA |
| **E2** — G.C. | Formateur, 5 ans, aujourd'hui consultant | Externe | Très faible aujourd'hui | Java, C#, technologies web |
| **E3** — S.F. | Coach, service accompagnement depuis 2019 | Interne | Recrutement, suivi des groupes, soft skills, recherche d'emploi, jurys | — |
| **E4** — F.D. | Formateur depuis 5 mois, développeur | Externe | En parallèle de son métier de développeur | .NET, C#, UML, SQL (groupes d'environ 10) |
| **E5** — Z.B. | Formateur depuis 2 ans, après une reconversion (logistique) | Externe | Principale | SQL, front (React, Angular, Vue, HTML/CSS), back (C#, Python, NestJS), analyse (E/A, schéma relationnel) (groupes d'environ 12) |
| **E6** — F.E. | Coach depuis 3 ans chez Technobel, formatrice depuis 30 ans | Interne | Surtout du coaching individuel ; au plus 1 jour de formation par semaine (soft skills) | Soft skills (groupes BA et infrastructure) |

Seules les initiales figurent ici. Aucun nom d'apprenant n'a été noté.

## Limites de l'échantillon

- **Six entretiens** : ce sont des signaux, pas une étude. Un constat partagé par la majorité est solide ; un constat isolé est une piste.
- **Les quatre formateurs sont externes.** Aucun formateur interne n'a été interrogé.
- **E2 ne forme presque plus** et **E4 forme depuis seulement 5 mois**, en parallèle d'un autre métier.
- **E6 n'a pas répondu** à la moitié des questions sur la solution (activité proposée, qui décrit le profil, application ou assistant, freins).

## Hypothèses du récapitulatif, confrontées aux entretiens

| Hypothèse du récapitulatif | Constat | Verdict |
|---|---|---|
| Le formateur manque de temps pour préparer | E1 : 1 jour de préparation pour ½ journée de cours quand rien n'existe, 1 h sinon. E2 : prépare sur la pause de midi ou après sa journée. E3 : environ 3 h pour une activité de groupe. E4 : 2 à 3 h par séance. E5 : 2 h, jusqu'à 2 h par jour pendant une semaine pour un cours lourd. E6 : **1 semaine, avec l'IA, pour 3 h d'animation** | **Confirmée** (6/6) |
| Le niveau des groupes est hétérogène | E1 et E2 : exercices en plus pour les rapides, binômes de niveaux différents. E4 : un senior et une personne « qui n'a jamais touché un PC » dans le même groupe, réclamation faite. E5 : plus d'autonomie aux avancés, plus de temps aux plus faibles | **Confirmée** (4/4 formateurs) |
| Le formateur connaît mal son groupe au démarrage | E1, E2, E5 : découvert « en cours de route ». E4 : part du principe qu'ils ne savent rien. E3 : rien n'est transmis au formateur sauf la logistique. E6 : un tableau personnel « rarement complété » ; les apprenants rencontrent leur formateur attitré, qui informe ses collègues | **Confirmée** (6/6) |
| Les supports sont confidentiels et ne peuvent pas être soumis à une IA | Première vague : les trois utilisent Claude ou Copilot **sous licence entreprise** et y donnent leurs documents. Seconde vague : E4 ne donne **aucun support** à un chatbot, E5 seulement des récaps en Markdown, E6 reste « dans un contexte abstrait » | **Partagée** : 3 donnent leurs documents, 3 limitent ce qu'ils donnent |
| Le profil de groupe pourra être enrichi par les résultats de test et les CV (CA18 et CA20) | E3 : tests psychotechniques, entretiens non formalisés, contenu « dans l'équipe accompagnement ». E6 : chaque entretien est saisi dans une **base Technobel** (potentiel, difficulté pédagogique, niveau d'études, mode d'apprentissage, connaissances, soft skills déclarées) ; tests verbal, numérique et psychologique, plus une étude de cas (BA) ou un test technique de base (administration, cybersécurité). Les données « restent internes à l'équipe Technobel » | **Nuancée** : la base est structurée, mais le changement de finalité demeure. Le CV reste abandonné ([ADR-0003](../adr/0003-sources-profil-groupe.md)). Il existe bien un **test technique** pour certaines formations : c'est la condition que l'ADR-0003 posait pour importer les résultats de test en V2 |
| Le public est majoritairement passif (moins de 10 % participent) | E1 impose des présentations orales ; E2 « stimule » ; E3 organise une réunion avec le formateur ; E4 multiplie les questions-réponses ; E5 va « à côté » des personnes ; E6 forme des sous-groupes, retire PC et téléphones, fait un tour de table | **Non mesurée** : le problème est reconnu, le chiffre n'est pas vérifié |
| Une activité de groupe ne porte jamais sur une personne (V2) | E3 a répondu sur son éthique (« ne pas mentir »), E6 sur sa pratique (« laisser les gens statiques trop longtemps », ne pas supposer que « les gens savent ») | **Non vérifiée** |

## Préférence : application ou outils dans l'assistant (MCP)

| | Préférence | Mots exacts |
|---|---|---|
| E1 | Dans son assistant, sans certitude | « Dans son Claude (pas sûr) » |
| E2 | Une application, mais pense que des collègues préféreraient MCP | « Personnellement une app » |
| E3 | Dans l'assistant | « Utilise beaucoup les projets dans Claude Code. Éviter d'avoir un outil en plus » |
| E4 | Une application ; connaît MCP | « App » |
| E5 | Une application, à condition qu'elle soit simple ; connaît MCP sans l'avoir branché | « Une app si intuitive » |
| E6 | Pas de réponse | — |

**Bilan : 3 pour l'application, 2 pour l'assistant.** Les avis restent partagés, ce qui confirme l'architecture hybride (application + serveur MCP).

## Freins et critères de succès

Le **coût de saisie** est le frein commun de la première vague :

- E1 : « prendre plus de temps de préparation qu'actuellement » ;
- E2 : « temps perdu à encoder par rapport au résultat » ;
- E3 : « peu d'encodage (10 trucs à cocher, par exemple) ».

La seconde vague ajoute la **qualité du contenu** :

- E4 : arrêter « que ça ne fonctionne pas bien, que le contenu n'est pas pertinent » ;
- E5 : arrêter « si pas d'avantage niveau temps et efficacité ».

Le concurrent réel reste **Claude utilisé seul** (E3 : « si pas de plus-value par rapport à ce que j'ai avec Claude Code »).

Critères de succès cités : gagner du temps (5/6), un « effet wow » (E2, et E4 : « que je ne pourrais pas faire mieux »), des idées originales, sans répétition (E2, E3). E5 fixe une limite : est inutile un assistant qui « fait tout ». Le formateur veut rester aux commandes.

## Idées nouvelles apportées

| Idée | Source | Lien avec le projet |
|---|---|---|
| Un **questionnaire rempli par les apprenants** pour définir le profil du groupe | E1, E5 (« questionnaire par personne ») ; E3 « si les questions sont en adéquation ». **E6 contre** : peur que les apprenants qui notent leurs difficultés attendent trop des coachs et formateurs | Retenu par l'ADR-0003 (import en V1 depuis la révision du 04/12), désormais discuté |
| Le profil décrit par **le commanditaire** de la formation (questionnaire) | E4 | Retenu en V2 par l'ADR-0003 (révision du 04/12) |
| **Exporter la base de recrutement** vers un tableau de suivi du groupe | E6 | Changement de finalité (RGPD) ; hors périmètre |
| Des **personas de groupe prédéfinis**, à choisir puis à ajuster | E2 | Retenu en V1 (ADR-0003) |
| Un **fil conducteur** (contexte, histoire) pour la séance | E1 | Intégré au plan de cours (`storyline`) |
| **Structurer l'avancement** d'un cours, « arriver au résultat de manière propre » | E5, sa principale difficulté | Rejoint le fil conducteur et la validation du plan |
| **Comprendre un support qui n'est pas le sien** | E4, sa principale difficulté | Argument pour la recherche dans les supports (RAG) |
| **Capsules de cours de 15 min** avec exercice ou quiz | E4 | Proche de la génération actuelle ; format à étudier |
| **Régler le niveau de difficulté** des exercices | E5 | Paramètre de génération possible |
| **Adapter le cours en cours de formation** | E2 | Correspond à CA11, aujourd'hui en P2 |
| Activités de groupe avec **matériel, variantes, originalité** | E3 | Précise CA25 (V2) |
| Activités construites à partir de **briques modulables et modifiables**, matériel créé selon un **modèle ou une charte** | E6 | Précise CA25 (V2) ; renforce sa priorité |
| **Évaluations régulières** : distinguer « je pense avoir compris » de « j'ai compris » | E3, E4 | Voir le point d'attention AI Act ci-dessous |
| **Correction automatique socratique** pour les apprenants | E5 | Hors périmètre : l'apprenant n'est pas utilisateur, et voir AI Act |
| **Tendances du marché du travail**, CV et lettres de motivation | E6 | Hors périmètre (préparation à l'emploi) |
| **Incohérence entre formateurs** d'un même cours, supports pas à jour | E2 | Problème réel, hors périmètre V1 |

## Impact sur le projet

### 1. Sources du profil de groupe (première vague, décidé)

Les entretiens montrent que l'information utile n'arrive pas au formateur avant le démarrage, et que la piste « recrutement » pose un problème de finalité.

```mermaid
flowchart LR
    subgraph Avant["Récapitulatif initial"]
        A1[Saisie du formateur] --> P1[Profil de groupe]
        A2[Résultats de test<br/>CA18, V2] --> P1
        A3[CV<br/>CA20, V2] --> P1
    end
    subgraph Decide["ADR-0003"]
        B1[Persona prédéfini<br/>choisi puis ajusté] --> P2[Profil de groupe]
        B2[Saisie courte<br/>valeurs à cocher] --> P2
        B3[Questionnaire apprenant<br/>import en V1] --> P2
        B4[Résultats de test<br/>V2, si test technique] --> P2
    end
```

**Apports de la seconde vague (propositions) :**

- Le **questionnaire apprenant** est contesté par E6. L'import est prévu en V1 : son contenu et la présentation de son usage doivent éviter de créer des attentes. Le questionnaire commanditaire, proposé par E4, est déjà prévu en V2.
- Les **résultats de test** : E6 confirme qu'un test technique existe pour certaines formations (étude de cas en BA, technique de base en administration et cybersécurité). La condition de l'ADR-0003 est remplie pour ces formations ; il reste à savoir sous quelle forme Technobel obtient les résultats.
- La V1 (persona + saisie courte) n'est pas touchée.

### 2. Canal principal

L'hybride reste justifié (3 pour l'application, 2 pour l'assistant). La valeur de Tandem doit être ce que Claude seul n'a pas : **le référentiel de compétences, les fiches méthode, le profil de groupe et la validation du plan**.

### 3. Confidentialité (proposition)

L'[ADR-0001](../adr/0001-choix-sdk-llm.md) écarte le LLM local au motif que les formateurs donnent déjà leurs supports à une IA. La seconde vague nuance ce constat : la moitié des personnes interrogées limite ce qu'elle confie à l'IA. La décision tient (données fictives en V1, licence entreprise), mais la justification de l'ADR est à reformuler : « une partie des formateurs » plutôt que « les formateurs ».

### 4. Activités de groupe (proposition)

E6 consacre **une semaine de préparation à 3 h d'animation**. Avec E3 (3 h par activité), c'est le temps de préparation le plus lourd relevé. Cela plaide pour rediscuter la place de CA25, aujourd'hui en V2, sans l'avancer en V1 tant que le cœur n'est pas livré.

### 5. Points d'attention

- **Binômes (CA17)** : proposer la méthode « binômes de niveaux différents » est dans le périmètre. **Composer** les binômes demande des niveaux par personne, alors que le récapitulatif ne stocke que des profils agrégés.
- **Évaluation des acquis** : trois demandes vont dans ce sens (E3, E4, E5). L'AI Act (annexe III) classe à haut risque les systèmes d'IA destinés à **évaluer les acquis d'apprentissage**. Générer un quiz que le formateur utilise reste possible ; noter les apprenants, corriger leur travail à leur place ou orienter leur parcours, non. À garder hors périmètre, avec cette justification.

## Décisions à prendre

| Décision | Proposition | Forme |
|---|---|---|
| Justification du rejet du LLM local | Licence entreprise et choix de ce qui est confié à l'IA ; le choix se fait à l'import du support | **Fait** : révision du 09/12 de l'ADR-0001 |
| Questionnaire apprenant (V1) | Questionnaire basique, sans difficultés personnelles ; banque de questions en V2 | **Fait** : révision du 09/12 de l'ADR-0003 |
| Résultats de test (V2) | Noter qu'un test technique existe pour certaines formations | **Fait** : révision du 09/12 de l'ADR-0003 |
| Priorité de CA25 (activités de groupe) | Rediscuter après la V1 | Mise à jour du récapitulatif |
| Niveau de difficulté des exercices | Étudier un paramètre de génération | À challenger |
| Priorité de CA11 | À rediscuter (1 signal, E2) | Mise à jour du récapitulatif |
| CA17 (binômes) | Limiter à une suggestion de méthode, ou retirer | Mise à jour du récapitulatif |

## Prochains entretiens

- Un **formateur interne** qui donne régulièrement cours : toujours aucun.
- Un formateur **sans licence entreprise**, pour vérifier si la confidentialité redevient un problème.
- Tester les **personas** sur une maquette : combien de temps pour choisir et ajuster ?
- Revenir vers **E6** pour les questions restées sans réponse (activité proposée, application ou assistant, freins).
