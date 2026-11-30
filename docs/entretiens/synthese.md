# Synthèse des entretiens utilisateurs

- **Date :** 30/11/2026
- **Statut :** constats établis ; les impacts sur le projet sont des **propositions** à challenger avant tout ADR.
- **Sources :** [guide formateur, entretien 1](guide-entretien-formateur.docx), [guide formateur, entretien 2](guide-entretien-formateur%20-%202.docx), [guide coach](guide-entretien-coach.docx).

## Objectif

Vérifier les hypothèses du [récapitulatif](../recap-copilote-pedagogique.md) à partir de la pratique réelle, avant de figer la V1. Les questions portaient sur des **faits passés** (« racontez-moi la dernière fois que… »), pas sur des intentions.

## Personnes interrogées

| | Profil | Statut | Activité de formation | Matières |
|---|---|---|---|---|
| **E1** — M.G. | Formatrice, 9 ans d'expérience | Externe | Principale (80 % formation, 10 % préparation, 10 % conseil) | BA, gestion de projet, gouvernance des données, Scrum, IA |
| **E2** — G.C. | Formateur, 5 ans, aujourd'hui consultant | Externe | Très faible aujourd'hui | Java, C#, technologies web |
| **E3** — S.F. | Coach, service accompagnement depuis 2019 | Interne | Recrutement, suivi des groupes, soft skills, recherche d'emploi, jurys | — |

Seules les initiales figurent ici. Aucun nom d'apprenant n'a été noté.

## Limites de l'échantillon

- **Trois entretiens** : ce sont des signaux, pas une étude. Un constat partagé par les trois est solide ; un constat isolé est une piste.
- **Les deux formateurs sont externes.** Aucun formateur interne n'a été interrogé.
- **E2 ne forme presque plus** : il n'a pas pu décrire une préparation récente, et les questions sur MCP sont restées sans réponse. Ses réponses reposent sur ses souvenirs.

## Hypothèses du récapitulatif, confrontées aux entretiens

| Hypothèse du récapitulatif | Constat | Verdict |
|---|---|---|
| Le formateur manque de temps pour préparer | E1 : 1 jour de préparation pour ½ journée de cours quand rien n'existe, 1 h sinon. E2 : prépare sur la pause de midi ou après sa journée. E3 : environ 3 h pour une activité de groupe | **Confirmée** (3/3) |
| Le niveau des groupes est hétérogène | E1 et E2 décrivent des stratégies (exercices en plus pour les rapides, binômes de niveaux différents) | **Confirmée** (2/2 formateurs) |
| Le formateur connaît mal son groupe au démarrage | E1 et E2 : découvert « en cours de route ». E3 : rien de formalisé, rien de transmis au formateur sauf la logistique, et les formateurs ne demandent rien | **Confirmée** (3/3) |
| Les supports sont confidentiels et ne peuvent pas être soumis à une IA | Les trois utilisent déjà Claude (ou Copilot) **avec une licence entreprise** et y donnent leurs supports ou documents internes | **Infirmée** pour ces profils |
| Le profil de groupe pourra être enrichi par les résultats de test et les CV (V2, CA18 et CA20) | E3 : les tests sont **psychotechniques** (maths, français, logique), pas des tests sur le référentiel. Les entretiens ne sont pas formalisés (notes papier, puis base interne). Ce qui est dit en entretien « reste dans l'équipe accompagnement » | **Infirmée** : source peu utile et finalité non prévue |
| Le public est majoritairement passif (moins de 10 % participent) | E1 impose des présentations orales ; E2 « stimule » ; E3 organise une réunion avec le formateur quand un groupe décroche | **Non mesurée** : le problème est reconnu, le chiffre n'est pas vérifié |
| Une activité de groupe ne porte jamais sur une personne (V2) | E3 a répondu sur sa propre éthique (« ne pas mentir »), pas sur ce point | **Non vérifiée** |

## Préférence : application ou outils dans l'assistant (MCP)

| | Préférence | Mots exacts |
|---|---|---|
| E1 | Dans son assistant, sans certitude | « Dans son Claude (pas sûr) » |
| E2 | Une application, mais pense que des collègues préféreraient MCP | « Personnellement une app » |
| E3 | Dans l'assistant | « Utilise beaucoup les projets dans Claude Code. Éviter d'avoir un outil en plus » |

**Bilan : 2 pour l'assistant, 1 pour l'application.** Les avis restent partagés, ce qui va dans le sens de l'architecture hybride prévue (application + serveur MCP).

## Freins et critères de succès

Le **coût de saisie** est le frein commun aux trois entretiens :

- E1 : « prendre plus de temps de préparation qu'actuellement » ;
- E2 : « temps perdu à encoder par rapport au résultat » ;
- E3 : « peu d'encodage (10 trucs à cocher, par exemple) ».

Le second frein vient de E3 : **« si pas de plus-value par rapport à ce que j'ai avec Claude Code »**. Les trois utilisent déjà Claude. Le concurrent réel de Tandem n'est pas un autre outil pédagogique, c'est **Claude utilisé seul**.

Critères de succès cités : gagner du temps (3/3), un « effet wow » pour peu de temps investi (E2), des idées créatives et originales, sans répétition (E2, E3).

## Idées nouvelles apportées

| Idée | Source | Lien avec le projet |
|---|---|---|
| Un **questionnaire rempli par les apprenants** pour définir le profil du groupe | E1, jugé pertinent par E3 « si les questions sont en adéquation » | Nouvelle source possible du profil de groupe |
| Des **personas de groupe prédéfinis**, à choisir puis à ajuster | E2 | Réduit la saisie ; s'appuie sur les profils contrastés déjà prévus dans les données fictives |
| Un **fil conducteur** (contexte, histoire) pour la séance | E1, sa principale difficulté | Pas explicite dans le workflow « plan de cours » |
| **Adapter le cours en cours de formation** (« en temps réel ou non ») | E2 | Correspond à CA11 (question libre à l'agent), aujourd'hui en P2 |
| Activités de groupe avec **matériel, variantes, originalité, « pas 2 fois la même chose »** | E3 | Précise CA25 (V2) ; « pas 2 fois » demande un historique des activités par groupe |
| **Évaluations régulières** pour vérifier qu'une notion est acquise | E3 | Nouveau besoin ; voir le point d'attention AI Act ci-dessous |
| **Incohérence entre formateurs** d'un même cours, supports pas à jour | E2 | Problème réel, hors périmètre V1 |

## Impact proposé sur le projet

Ces propositions sont à **challenger** avant d'écrire un ADR.

### 1. Sources du profil de groupe

Les trois entretiens montrent que l'information n'existe pas avant le démarrage, et que la piste « recrutement » ne fonctionne pas.

```mermaid
flowchart LR
    subgraph Avant["Récapitulatif actuel"]
        A1[Saisie du formateur] --> P1[Profil de groupe]
        A2[Résultats de test<br/>CA18, V2] --> P1
        A3[CV<br/>CA20, V2] --> P1
    end
    subgraph Propose["Proposition après entretiens"]
        B1[Persona prédéfini<br/>choisi puis ajusté] --> P2[Profil de groupe]
        B2[Saisie courte<br/>valeurs à cocher] --> P2
        B3[Questionnaire<br/>rempli par les apprenants, V2] --> P2
    end
```

- **V1** : personas prédéfinis + saisie courte en valeurs fermées. C'est cohérent avec la règle « valeurs fermées, pas de texte libre » déjà présente dans le récapitulatif.
- **V2** : remplacer CA18 (test) et CA20 (CV) par un questionnaire apprenant agrégé. Conséquence positive : le traitement le plus sensible au regard du RGPD (le CV) disparaît.

### 2. Canal principal

La valeur de Tandem doit être ce que Claude seul n'a pas : **le référentiel de compétences, les fiches méthode, le profil de groupe et la validation du plan**. Comme 2 personnes sur 3 veulent rester dans leur assistant, il faut exposer ces éléments par MCP, et pas seulement les supports. Le serveur `course-materials` actuel n'expose que les supports, déjà accessibles à Claude Code (E1 : « Claude Code travaille sur ses docs »).

### 3. Confidentialité et feuille de route V3

L'argument « LLM local en V3 » perd du poids pour les formateurs interrogés. Il reste valable pour une organisation sans licence entreprise. À reformuler dans le récapitulatif plutôt qu'à supprimer.

### 4. Points d'attention

- **Binômes (CA17)** : proposer la méthode « binômes de niveaux différents » est dans le périmètre. **Composer** les binômes demande des niveaux par personne, alors que le récapitulatif ne stocke que des profils agrégés. CA17 est donc incohérent avec le modèle de données actuel.
- **Évaluation des acquis** : l'AI Act (annexe III) classe à haut risque les systèmes d'IA destinés à **évaluer les acquis d'apprentissage**. Générer un QCM que le formateur utilise reste possible ; noter les apprenants ou orienter leur parcours, non. À garder hors périmètre, avec cette justification.

## Décisions à prendre

| Décision | Proposition | Forme |
|---|---|---|
| Sources du profil de groupe | Personas + saisie courte en V1 ; questionnaire apprenant en V2 ; abandon de CA18 et CA20 | ADR |
| Canal principal | Hybride maintenu ; exposer aussi profils, méthodes et validation par MCP | ADR |
| Fil conducteur | L'intégrer au workflow « plan de cours » | Mise à jour du récapitulatif |
| Priorité de CA11 | À rediscuter (1 signal, E2) | Mise à jour du récapitulatif |
| CA17 (binômes) | Limiter à une suggestion de méthode, ou retirer | Mise à jour du récapitulatif |
| Confidentialité V3 | Reformuler l'argument | Mise à jour du récapitulatif |

## Prochains entretiens

- Un **formateur interne** qui donne régulièrement cours : aucun n'a été interrogé.
- Un formateur **sans licence entreprise**, pour vérifier si la confidentialité redevient un problème.
- Tester les **personas** sur une maquette : combien de temps pour choisir et ajuster ?
