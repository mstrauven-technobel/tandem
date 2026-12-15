# Recherche sémantique (embeddings et base vectorielle)

> La partie **R** (*Retrieval*, recherche) du RAG. La génération qui utilisera ces résultats (parties A et G) n'est pas encore implémentée : elle arrive avec le premier workflow LLM (n° 12 et 13 du [découpage](../decoupage-v1.md)) et aura son propre document.

## 1. Pourquoi

Un formateur ne cherche pas avec les mots du support. Il décrit un symptôme : « ma boucle affiche `undefined` au dernier passage ». La section qui répond s'appelle « L'erreur de un (off-by-one) » : aucun mot en commun avec la question.

- Une **recherche par mots-clés** cherche les mots de la question. Elle remonterait toutes les sections qui parlent de « boucle », sans savoir laquelle explique ce symptôme.
- Une **recherche sémantique** compare le **sens** des textes, pas leurs mots. Elle retrouve la bonne section.

C'est ce qui permettra de donner au LLM les **bons extraits** de nos supports : des pièges, des conventions et des exercices internes qu'il ne peut pas deviner. Sans recherche fiable, il répondrait avec ses connaissances générales, ou à partir d'un extrait hors sujet.

## 2. À quoi elle sert dans l'app

| Moment | Ce qui se passe | État |
|---|---|---|
| Indexation des supports et des fiches méthode | `npm run index -w tools/indexer` transforme chaque section en vecteur et l'enregistre dans ChromaDB | Fait |
| Import d'un PDF de documentation | Le texte est découpé, transformé en vecteurs et indexé ([ADR-0005](../adr/0005-ingestion-documents-pdf.md)) | Fait |
| Évaluation | `npm run eval -w tools/indexer` pose 45 questions au vrai index et mesure la qualité de la recherche | Fait |
| Génération (fiche méthode, plan, capsule) | Le workflow cherche les sections utiles, puis les donne au LLM | À venir (n° 13) |
| Serveur MCP | L'outil `search_course_materials` expose cette recherche à Claude Desktop et à l'API ([MCP](mcp.md)) | Fait |

Trois collections ChromaDB : `course_materials` (sections des supports), `teaching_methods` (fiches méthode) et `reference_documents` (PDF importés).

## 3. Comment ça marche

**Un embedding** est une liste de nombres (un **vecteur**) qui représente le sens d'un texte. Le modèle a appris à placer les textes de sens proche à des positions proches. Chez nous, un vecteur a **384 nombres**.

**À l'indexation** (une fois par section) :

1. On découpe : **une section du support = un morceau** ([ADR-0004](../adr/0004-canevas-et-decoupage-rag.md)).
2. On construit le texte à vectoriser : titre du support, titre de la section, puis le contenu. Les titres donnent le contexte.
3. On compte les tokens : au-delà de **512**, le modèle couperait la fin **sans prévenir**. La section est alors refusée avec un message, jamais tronquée.
4. Le modèle calcule le vecteur, **sur notre machine**.
5. On enregistre dans ChromaDB : le vecteur, le contenu, et des **métadonnées** (support, version, section, type, formation, module, compétences).

**À la recherche** (à chaque question) :

1. Le modèle calcule le vecteur de la question.
2. ChromaDB cherche les vecteurs les plus proches, **parmi les seules sections de la formation demandée** (filtre sur les métadonnées).
3. Il renvoie les k plus proches, du meilleur au moins bon, avec un **score** de proximité (la similarité cosinus, entre -1 et 1).

**Deux détails du modèle à connaître** :
- **Les préfixes** : le modèle e5 attend `passage: ` devant un texte indexé et `query: ` devant une question. Sans eux, la qualité baisse (carte du modèle).
- **Des vecteurs normalisés** (longueur 1) : la similarité cosinus devient un simple produit scalaire.

## 4. Bibliothèques choisies et pourquoi

| Rôle | Choix | Version |
|---|---|---|
| Modèle d'embeddings | **multilingual-e5-small** (portage `Xenova/multilingual-e5-small`), quantifié en 8 bits | commit `761b726…` figé |
| Exécution du modèle en Node | **Transformers.js** (`@huggingface/transformers`) | 4.3.2 |
| Base vectorielle | **ChromaDB** (serveur dans Docker, client JS) | serveur 1.5.9, client 3.5.0 |

Pourquoi :
- **Embeddings calculés localement.** Aucun texte des supports, qui sont confidentiels, ne part vers un service en ligne pour être indexé. Le modèle est téléchargé une fois, avec ses empreintes SHA-256 vérifiées, puis tout fonctionne hors ligne, tests compris. Une API d'embeddings en ligne aurait été plus simple, mais elle aurait envoyé tout le corpus à un tiers et coûté à chaque indexation.
- **Multilingue** : nos supports et les questions sont en français.
- **Petit** : environ 120 Mo en 8 bits, contre 470 Mo en pleine précision. Il se charge en environ une seconde et calcule assez vite sans GPU.
- **ChromaDB** : un conteneur Docker, des métadonnées filtrables (dont les tableaux de compétences, avec `$contains`), un client JavaScript. C'est assez pour la V1. Le reste de l'app ne le voit qu'à travers le port `VectorStore`, avec un faux pour les tests et un contrat de tests commun : on peut changer de base sans toucher aux règles métier.

Il n'y a pas d'ADR dédié au choix du modèle et de ChromaDB : la stack a été fixée dans le [récapitulatif](../recap-copilote-pedagogique.md). L'ADR-0004 fixe le découpage, l'ADR-0005 les documents importés.

## 5. Exemple concret

Valeurs mesurées le 08/12/2026 sur l'index réel (280 sections).

**Entrée** : « Ma boucle affiche undefined au dernier passage, d'où ça vient ? », formation `DEV`.

1. **Vecteur de la question** : 384 nombres, qui commencent par `0.032, -0.023, -0.020, -0.057…`, de longueur 1,000.
2. **Recherche** dans ChromaDB, filtrée sur `trainingCode = DEV`, en 21 ms.
3. **Sortie**, les 3 premières sections :

| Rang | Score | Section | Type |
|---|---|---|---|
| 1 | 0,853 | `dev-loops/pitfall-off-by-one` | Piège |
| 2 | 0,849 | `dev-loops/concept-for-loop` | Notion |
| 3 | 0,844 | `dev-loops/concept-while-loop` | Notion |

La bonne section sort en premier, alors que son titre n'a aucun mot en commun avec la question. Les deux suivantes parlent aussi de boucles, avec des scores très proches : c'est le sens général qui les rapproche.

**Ce que le score ne dit pas** : la même question posée sur la formation `NET` (qui ne parlait alors que de VLAN) donne encore `0,804` pour un piège sur les VLAN. Les scores de ce modèle sont **serrés** : ils servent à **classer** les résultats d'une recherche, pas à dire « rien de pertinent ». C'est pour cela qu'il n'y a pas de seuil dans le code.

### Mesurer la qualité : le jeu d'évaluation

On ne peut pas juger une recherche sur un seul exemple. Le jeu d'évaluation ([data/rag-evaluation.json](../../data/rag-evaluation.json)) contient 45 questions écrites à la main, chacune avec **la** section qui doit sortir. Les questions décrivent un symptôme, sans reprendre les mots de la section : sinon le score serait trop beau pour rien prouver. Treize questions visent un point faible précis : 4 paraphrases sans aucun mot du support, 4 questions en anglais sur des sections en français, et 5 pièges où la réponse est dans l'un de deux supports voisins (boucle JavaScript ou `@for` d'Angular, VLAN ou routage entre VLAN).

Deux mesures :
- **hit@k** : part des questions dont la bonne section est dans les k premiers résultats ;
- **MRR** (*Mean Reciprocal Rank*) : moyenne de 1/rang. Elle vaut 1 si la bonne section est toujours première, 0,5 si elle est toujours deuxième, et 0 si elle est absente.

Résultats sur l'index réel :

| Mesure | Jeu | Supports indexés | hit@1 | hit@3 | hit@5 | MRR@5 |
|---|---|---|---|---|---|---|
| Première mesure | 16 questions | 12 | 50 % | 69 % | 69 % | 0,59 |
| 15/12/2026 | 32 questions | 20 | 47 % | 75 % | 78 % | 0,61 |
| 15/12/2026 | 45 questions | 20 | 47 % | 71 % | 80 % | 0,59 |

Le 15/12/2026, huit supports ont été ajoutés (bases de JavaScript, fondamentaux réseau), avec deux questions chacun. Les 16 premières questions gardent exactement les mêmes rangs : les nouveaux supports ne gênent pas la recherche sur les anciens.

Le même jour, les 13 questions ciblées ont été ajoutées. Résultat par type :

| Type | Questions | Rangs | MRR@5 |
|---|---|---|---|
| Paraphrases | 4 | 1, 5, deux absentes | 0,30 |
| Anglais | 4 | 1, 1, 3, 4 | 0,65 |
| Pièges entre supports voisins | 5 | 1, 1, 1, 3, 5 | 0,71 |

Ce que la mesure révèle :
- **Une section « aimant »** : `dev-angular-signals/concept-computed` sort en premier sur des questions sans rapport (formulaire, liste qui clignote). Exemple : « Quand je clique sur Annuler, mes champs se vident » donne `concept-computed` (0,830) devant toute section sur les formulaires, et la bonne (`pitfall-reset-to-null`) n'est pas dans les 5 premières.
- **Une section générale passe devant les pièges précis** : `convention-http-ux` devance deux pièges HTTP. Même effet sur les supports réseau : l'introduction du support sort souvent avant la section qui répond (`net-ethernet/intro-why-switching` devant la table d'adresses MAC).
- **Les paraphrases sont le vrai point faible** : sans les mots du support, deux questions sur quatre ne trouvent pas leur section. « Répéter un calcul sans savoir combien de fois » trouve l'introduction des boucles, pas la boucle `while`. « Deux critères remplis en même temps » ne trouve même pas le support sur les conditions.
- **L'anglais fonctionne** : le modèle est multilingue, une question en anglais trouve la section en français (deux premières places sur quatre).
- **Les supports voisins ne se confondent pas** : la boucle JavaScript et le `@for` d'Angular sortent chacun en premier sur leur question. Les pièges réseau trouvent le bon support, mais derrière son introduction.
- **Le bon support, la mauvaise section** : « Mon total affiche 52 au lieu de 7 » trouve d'abord l'exercice du panier du support sur les variables, pas la notion sur les types qui explique le symptôme.

Ces chiffres sont une **base de référence**. Toute amélioration (texte vectorisé, découpage, modèle) se mesurera avec le même jeu.

## 6. Schéma

```mermaid
flowchart LR
    subgraph Indexation["Indexation (une fois par section)"]
        S[Section du support<br/>titre + contenu] --> P["passage: titre — section<br/>contenu"]
        P --> T{Plus de<br/>512 tokens ?}
        T -- oui --> R[Refusée<br/>avec un message]
        T -- non --> M1[Modèle local<br/>multilingual-e5-small]
        M1 --> V1[Vecteur de 384 nombres]
        V1 --> C[(ChromaDB<br/>vecteur + contenu<br/>+ métadonnées)]
    end
    subgraph Recherche["Recherche (à chaque question)"]
        Q["query: question du formateur"] --> M2[Même modèle local]
        M2 --> V2[Vecteur de la question]
        V2 --> K[Plus proches voisins<br/>filtrés par formation]
        C --> K
        K --> O[k sections<br/>avec leur score]
    end
```

## 7. Dans le code

| Fichier | Rôle |
|---|---|
| [packages/embeddings/src/model.ts](../../packages/embeddings/src/model.ts) | Modèle figé : identifiant, commit, fichiers et leurs SHA-256, 384 dimensions |
| [packages/embeddings/src/local-embedder.ts](../../packages/embeddings/src/local-embedder.ts) | Chargement local (jamais le réseau), préfixes `passage:` / `query:`, normalisation, lots de 32, comptage des tokens |
| [packages/vector-store/src/vector-store.ts](../../packages/vector-store/src/vector-store.ts) | Port `VectorStore`, texte vectorisé (`textToEmbed`), identifiant d'un morceau |
| [packages/vector-store/src/chroma-vector-store.ts](../../packages/vector-store/src/chroma-vector-store.ts) | Adaptateur ChromaDB : distance cosinus vérifiée, métadonnées, filtres, score = 1 - distance |
| [packages/vector-store/src/vector-store.contract.ts](../../packages/vector-store/src/vector-store.contract.ts) | Contrat de tests passé par le faux et par le vrai ChromaDB |
| [tools/indexer/src/index-course-material.ts](../../tools/indexer/src/index-course-material.ts) | Indexation d'un support : tokens, empreinte, versions |
| [tools/indexer/src/rag-evaluation.ts](../../tools/indexer/src/rag-evaluation.ts) et [evaluate-rag.ts](../../tools/indexer/src/evaluate-rag.ts) | Calcul de hit@k et du MRR, script de mesure |

**Questions probables du jury**

- **« Pourquoi ne pas envoyer les textes à une API d'embeddings ? »** Les supports sont confidentiels. Calculés sur notre machine, ils ne sortent jamais pour être indexés. Seuls les extraits retenus partiront vers le LLM, plus tard.
- **« Que se passe-t-il avec une section trop longue ? »** Le modèle lit 512 tokens au plus et couperait la fin sans erreur. Nous comptons les tokens avec le tokenizer du modèle lui-même, et nous refusons la section, avec le nom du support et de la section. Rien n'est tronqué en silence.
- **« Comment savez-vous que la recherche est bonne ? »** Par le jeu d'évaluation : 45 questions, la section attendue pour chacune, hit@1 de 47 %, hit@5 de 80 % et MRR de 0,59. La mesure a aussi montré où elle se trompe (la section « aimant », les paraphrases).
- **« Un formateur DEV peut-il recevoir une section NET ? »** Non : chaque recherche est filtrée par formation dans ChromaDB, et un test du contrat le vérifie (« never returns a section of another training »).
- **« Pourquoi un score de 0,80 pour une question hors sujet ? »** Les scores de ce modèle sont serrés : ils classent les résultats d'une recherche mais ne disent pas si un résultat est pertinent dans l'absolu. Il n'y a donc pas de seuil ; c'est le LLM qui devra dire « je ne sais pas » (à mesurer au n° 13b).

## 8. Limites

- **Pas encore de génération.** Les sections trouvées ne sont encore données à aucun LLM : c'est l'objet des n° 12 et 13.
- **La qualité est moyenne** : 47 % en première position, 80 % dans les cinq premières. Il y a des pistes, toutes à mesurer avec le même jeu : revoir le texte vectorisé des sections « aimants », essayer un modèle plus grand, ou combiner avec une recherche par mots-clés (recherche hybride).
- **Pas de « rien trouvé »** : la recherche renvoie toujours k résultats, même hors sujet (voir l'exemple `NET`).
- **Un jeu d'évaluation petit et écrit par nous** : 45 questions, dont 16 pour la formation `NET`. Il suffit pour comparer deux versions, pas pour une statistique fine.
- **Changer de modèle oblige à tout réindexer** : les vecteurs de deux modèles ne sont pas comparables.
- **V3** : avec PostgreSQL et des données réelles, une base vectorielle dans PostgreSQL pourrait remplacer ChromaDB. Le port `VectorStore` et son contrat de tests sont là pour ce changement.
