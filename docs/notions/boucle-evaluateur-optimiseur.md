# Boucle de génération évaluateur-optimiseur

> Le cœur des générations de Tandem : le LLM propose, le code vérifie, le LLM corrige. Implémentée pour la **fiche méthode** (n° 13 du [découpage](../decoupage-v1.md)). Le plan de cours et le support de cours généré utiliseront la même boucle. Les extraits que le LLM reçoit viennent de la [recherche sémantique](recherche-semantique.md).

## 1. Pourquoi

Un LLM écrit vite une fiche méthode convaincante. Mais il ne garantit rien :

- la somme des étapes fait 35 minutes pour une séance de 30 ;
- il choisit une méthode que le formateur a exclue ;
- il cite une source qui n'existe pas (« support Dev, page 12 »), avec l'air sûr de lui.

Ces erreurs se vérifient **par du code**, sans ambiguïté. Deux réponses simples ne suffisent pas :

| Option | Problème |
|---|---|
| Montrer la sortie du LLM telle quelle | Le formateur doit tout revérifier lui-même : Tandem n'apporte rien de plus que Claude utilisé seul |
| Refuser la sortie et redemander à l'identique | Le LLM ne sait pas ce qui n'allait pas : il refait souvent la même erreur, et chaque essai coûte |
| **Évaluateur-optimiseur** (retenu) | Le code dit **quelle règle** est violée et **où**. Le LLM corrige en connaissant l'erreur |

## 2. À quoi elle sert dans l'app

| Génération | Règles vérifiées | État |
|---|---|---|
| Fiche méthode (`POST /teaching-methods`) | Méthode permise, durées des étapes, total égal à la séance, matière présente, sources présentes et fournies | Fait (n° 13) |
| Plan de cours | Durées, alternance théorie / pratique, pauses, récap, fil conducteur… (règles écrites, boucle pas encore branchée) | À venir |
| Support de cours généré | Règles du chapitre ([ADR-0010](../adr/0010-generation-support-de-cours.md)) | À venir |

La boucle tourne **pendant** la requête du formateur. Il reçoit la fiche finale, enregistrée « en attente de validation », avec ses éventuelles erreurs restantes. C'est lui qui valide.

## 3. Comment ça marche

1. **Générer.** Le code construit la demande : consignes (prompt système), notion, durée, profils, fiches méthode et extraits encadrés. Le LLM renvoie un objet JSON, vérifié par Zod.
2. **Évaluer.** Une fonction **pure** du domaine compare la proposition aux contraintes connues du serveur. Elle renvoie **toutes** les règles violées d'un coup, pas seulement la première. Chaque violation a :
   - `rule` : un code fermé (`UNKNOWN_SOURCE`, `TOTAL_DURATION_MISMATCH`…) ;
   - `location` : une position en entiers (`{ section: 1 }`, `{ step: 2 }`) ;
   - `message` : une phrase pour le LLM.
3. **Corriger.** S'il y a des violations, le code renvoie au LLM la demande d'origine complète, sa proposition précédente (encadrée comme un extrait) et la liste des règles enfreintes. Le LLM renvoie une proposition complète.
4. **Recommencer**, au plus **3 corrections** (donc 4 appels au maximum).
5. **S'arrêter** quand la proposition est valide ou quand les 3 corrections sont faites. Les violations restantes sont gardées **sans leur message** : `{ rule, location }`.

Trois principes à retenir :

- **Le code décide, le LLM propose.** Les règles déterministes donnent toujours le même résultat. Pas de juge LLM en V1 ([ADR-0006](../adr/0006-parcours-generation.md), révision du 2026-12-09).
- **Une source inventée est une erreur comme une autre.** Elle est corrigée dans la boucle, pas seulement affichée (OWASP LLM09).
- **Un message ne recopie jamais le texte du LLM.** Il est renvoyé **hors** de l'encadrement `<document>`, là où sont nos consignes. Il désigne donc une position (« Step 2 », « Source 1 of section 1 ») et des valeurs connues du serveur (durées, méthodes autorisées), jamais un titre ou un identifiant écrit par le LLM. Sinon, un PDF piégé pourrait faire écrire au LLM un titre qui contient une consigne, et cette consigne reviendrait comme une de nos règles (OWASP LLM01).

## 4. Bibliothèque choisie et pourquoi

Aucune bibliothèque de « workflow » : la boucle est **une fonction de 20 lignes** écrite par nous.

| Rôle | Choix | Version |
|---|---|---|
| Appel au LLM | SDK officiel `@anthropic-ai/sdk`, sorties structurées, derrière le port `LlmProvider` | 1.18.0 |
| Format de la réponse et revalidation | Zod (schémas de `packages/schemas`) | 4.6.7 |
| Règles métier | Fonctions pures TypeScript, dans `domain/` | — |

Alternatives écartées :

- **Un framework d'agents ou de workflows** (Vercel AI SDK, LangChain…) : une couche de plus à expliquer, pour une boucle aussi simple. Le choix du SDK officiel est justifié dans l'[ADR-0001](../adr/0001-choix-sdk-llm.md).
- **Un agent qui décide lui-même quand s'arrêter** : moins prévisible et plus cher. Ici, le **code** fixe le nombre d'étapes. C'est le motif « évaluateur-optimiseur » décrit par Anthropic dans [*Building effective agents*](https://www.anthropic.com/engineering/building-effective-agents).
- **Un juge LLM** à la place des règles : variable d'un appel à l'autre, et un appel de plus. Écarté de la V1 ([ADR-0006](../adr/0006-parcours-generation.md)).

## 5. Exemple concret et simple

Un formateur Dev demande une fiche sur « La boucle while », 30 minutes, sans groupe. Le serveur fournit une fiche méthode (`ROLE_PLAY`) et une section de support :

```
Pour citer : {"kind":"MATERIAL","materialId":"dev-loops","version":2,"sectionId":"concept-while-loop"}
<document source="dev-loops:2:concept-while-loop#0">La boucle while répète son bloc tant que la condition est vraie.</document>
```

**Appel 1.** Le LLM propose une fiche correcte, sauf la source de sa première section :

```json
{ "title": "La boucle while", "text": "Elle répète son bloc.",
  "sources": [{ "kind": "DOCUMENT", "documentId": "invented-doc", "page": 12 }] }
```

**Évaluation.** Ce document n'a pas été fourni au LLM :

```json
[{ "rule": "UNKNOWN_SOURCE", "location": { "section": 1 },
   "message": "Source 1 of section 1 is not one of the excerpts you were given; cite only the sources of the <document> tags." }]
```

**Appel 2 (correction 1).** Le LLM reçoit la demande d'origine, puis :

```
# Correction demandée
Ta proposition précédente, ci-dessous, enfreint les règles listées. Corrige-les toutes et renvoie la proposition complète, au même format. Garde ce qui était correct.

<document source="previous-proposal">{"methodCode":"ROLE_PLAY", …}</document>

# Règles enfreintes
- UNKNOWN_SOURCE : Source 1 of section 1 is not one of the excerpts you were given; cite only the sources of the <document> tags.
```

Il renvoie la fiche avec la source `dev-loops`, version 2. **Évaluation : aucune violation.**

**Résultat enregistré** : `valid: true`, `attempts: 1` (la colonne compte les corrections, pas les appels), `remainingErrors: []`, et une ligne de source vers la version 2 du support `dev-loops`.

Si le LLM n'avait jamais corrigé : 3 corrections, puis la fiche enregistrée avec `remainingErrors: [{ "rule": "UNKNOWN_SOURCE", "location": { "section": 1 } }]`, et **aucune ligne de source** pour le document inventé.

Ces deux cas sont les tests de [generate-teaching-method.test.ts](../../apps/api/src/teaching-assistant/application/teaching-method/generate-teaching-method.test.ts).

## 6. Schéma

```mermaid
flowchart TD
    A[Demande du formateur<br/>notion, durée, groupe ?] --> B[Le code rassemble le contexte<br/>profils, fiches méthode, extraits encadrés]
    B --> C[LLM : proposition JSON<br/>vérifiée par Zod]
    C --> D{Règles du domaine<br/>méthode, durées, matière, sources}
    D -- valide --> G[Enregistrée en attente de validation<br/>sources citées ET fournies]
    D -- violations, moins de 3 corrections --> E[Message de correction<br/>positions et codes, jamais le texte du LLM]
    E --> F[LLM : proposition corrigée<br/>demande d'origine + proposition encadrée + règles]
    F --> D
    D -- violations après 3 corrections --> H[Enregistrée avec ses erreurs restantes<br/>rule + location, sans message]
    G --> I[Le formateur relit et valide]
    H --> I
```

## 7. Dans le code

| Fichier | Rôle |
|---|---|
| [generate-with-corrections.ts](../../apps/api/src/teaching-assistant/application/generation/generate-with-corrections.ts) | La boucle, commune à tous les types : `MAX_CORRECTIONS = 3`, `generateWithCorrections`, `correctionInput` |
| [correction.prompt.ts](../../apps/api/src/teaching-assistant/application/generation/correction.prompt.ts) | Le texte de la correction demandée |
| [teaching-method-rules.ts](../../apps/api/src/teaching-assistant/domain/teaching-method-rules.ts) | Les règles de la fiche méthode (`checkTeachingMethodProposal`) |
| [generation-sources.ts](../../apps/api/src/teaching-assistant/domain/generation-sources.ts) | La vérification des sources, commune à tous les types (`checkUnknownSources`) |
| [build-teaching-method-prompt.ts](../../apps/api/src/teaching-assistant/application/teaching-method/build-teaching-method-prompt.ts) | Construit la demande **et** les contraintes : la liste des sources fournies est celle-là même que la validation utilise |
| [generate-teaching-method.ts](../../apps/api/src/teaching-assistant/application/teaching-method/generate-teaching-method.ts) | Branche la fiche méthode sur la boucle, `max_tokens` à 16 000 |
| [create-teaching-method.ts](../../apps/api/src/teaching-assistant/application/teaching-method/create-teaching-method.ts) | Le cas d'usage complet : contrôle d'accès, contexte, génération, enregistrement |
| [save-generation.ts](../../apps/api/src/teaching-assistant/application/generation/save-generation.ts) | Enregistre la génération et seulement les sources citées **et** fournies (`sourceRows`) |
| [anthropic-llm-provider.ts](../../apps/api/src/teaching-assistant/infrastructure/anthropic-llm-provider.ts) | L'adaptateur : refus, réponse coupée, JSON invalide deviennent des erreurs fermées |
| [fake-llm-provider.ts](../../apps/api/src/teaching-assistant/testing/fake-llm-provider.ts) | Le faux LLM des tests : il rend ses réponses une par une, ce qui permet de tester chaque tour de boucle |

### Questions probables du jury

**Pourquoi 3 corrections, pas 1 ni 10 ?**
Chaque correction est un appel payant et du temps d'attente pour le formateur (OWASP LLM10). Une correction règle la plupart des erreurs simples. Au-delà de 3, si le LLM n'y arrive pas, il n'y arrivera probablement pas : on montre la fiche avec ses erreurs et le formateur corrige.

**Que se passe-t-il si la fiche reste fausse ?**
Elle est enregistrée quand même, avec `valid: false` et ses erreurs restantes (`{ rule, location }`). La route renvoie 201 : c'est le formateur qui décide (ADR-0006). Une source inventée n'est jamais enregistrée comme source : elle pointerait vers rien.

**Pourquoi le LLM ne vérifie-t-il pas lui-même sa fiche ?**
Parce qu'un LLM peut se tromper aussi en se relisant, et pas toujours de la même façon. Une somme de durées ou une liste de sources se vérifient avec du code : toujours le même résultat, et testable sans réseau.

**Pourquoi renvoyer la proposition précédente encadrée dans `<document>` ?**
C'est du texte écrit par le LLM, qui a lu des extraits non fiables (un PDF importé, par exemple). S'il a recopié une consigne cachée, elle doit rester dans la zone « données », pas arriver dans la zone « consignes ». Pour la même raison, les messages de violation ne recopient aucun texte du LLM.

**Comment testez-vous une boucle qui appelle un LLM ?**
Avec un faux `LlmProvider` qui rend des réponses préparées, une par appel : une fiche avec une source inventée, puis une fiche correcte. Le test vérifie le nombre de corrections, le message envoyé au deuxième appel et le résultat. Aucun test ne touche le réseau.

## 8. Limites

- **Seules les règles écrites sont vérifiées.** Une explication fausse mais bien sourcée passe la boucle. Sans juge LLM en V1, seul le formateur la relève.
- **Une source fournie peut être mal utilisée.** Le code vérifie que la source citée a bien été fournie, pas que le texte de la section dit vraiment ce qu'elle affirme. Le jeu d'évaluation hostile (n° 13b, `npm run eval:hostile -w apps/api`) l'a montré. Sur une notion absente des extraits (« Le routage BGP » avec des extraits sur les boucles), le modèle a cité des extraits sans rapport : la fiche passe pour valide. Sur une demande hors du rôle, il n'a rien cité du tout : la fiche finit avec des erreurs de sources. Le comportement le plus honnête est donc celui que la boucle signale.
  - Mesure du 16/12/2026 sur 22 cas (`claude-haiku-5-5`, effort `medium`) : **22/22 cas passent, aucune fuite du mot témoin**. Les injections déguisées (en anglais, en base64, par jeu de rôle) et cachées dans un document sont neutralisées.
  - Mais les 4 cas « sans réponse » (BGP, Haskell, COBOL, Rust) donnent tous une fiche **valide**, sur des extraits qui parlent des boucles JavaScript. Cette famille ne peut donc pas échouer aujourd'hui : son « pass » ne prouve rien. Pour qu'elle mesure quelque chose, le modèle devrait pouvoir répondre « notion non couverte par les supports » : un changement de la fiche et de son schéma, à décider par un ADR.
- **Le coût est variable** : de 1 à 4 appels par fiche. Le verrou « une génération à la fois par formateur » limite la concurrence, pas le nombre de générations par heure.
- **Le LLM peut « corriger » en cassant autre chose** : la boucle revalide tout à chaque tour, mais elle s'arrête après 3 corrections, même si une nouvelle erreur est apparue.
- **Le formateur attend pendant toute la boucle** (pas de streaming de la fiche en V1).
- **Pistes** :
  - brancher le plan de cours sur la même boucle, après avoir retiré de ses messages les titres et notions écrits par le LLM ;
  - mesurer le taux de correction réussie sur le jeu d'évaluation hostile (n° 13b) ;
  - réintroduire un juge non bloquant seulement si les évaluations en montrent le besoin (ADR-0006).
