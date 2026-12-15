# ADR-0016 — Diagrammes dans les générations : source Mermaid écrite par le LLM, dessinée dans le front

- **Statut :** accepté
- **Date :** 2026-12-15

## Contexte

Une fiche méthode sur « Diagramme d'activité », avec exercices, ne propose que du code. Le formateur attend des diagrammes à dessiner. La matière de la fiche n'en contient pas non plus, alors que pour l'UML le diagramme est la base. Trois causes :

- le prompt impose le code : au niveau 1, l'apprenant « lit du code », et « le corrigé est du code seul » ;
- le schéma ne prévoit aucun diagramme, ni dans un exercice ni dans une section de la matière : seulement du texte ;
- le front affiche toujours le corrigé comme un bloc de code.

Le défaut touche toutes les notions qui ne s'écrivent pas en code : UML, topologie réseau (formation NET), algorithmique en organigramme.

Faits vérifiés le 15/12/2026 sur npm et la documentation officielle (mermaid.js.org) :

- `mermaid` 12.4.1, licence MIT, paquet ESM ; il demande Node 22.12 ou plus (Tandem : Node 24).
- `mermaid.render(id, texte)` renvoie une promesse `{ svg }` : le dessin est une chaîne SVG. Il a besoin d'un DOM, donc du navigateur.
- `securityLevel` vaut `'strict'` par défaut : « HTML tags in the text are encoded and click functionality is disabled ». Ce réglage fait partie de la liste `secure` : une directive `%%{init}%%` écrite dans le diagramme ne peut pas le changer.
- `htmlLabels` (réglage global) choisit des balises HTML pour les libellés ; à `false`, les libellés restent du texte SVG.
- `mermaid.parse(texte, { suppressErrors: true })` renvoie `false` pour un diagramme illisible.

## Options

| Critère | A. Prompt seul, diagramme en texte PlantUML | **B. Source Mermaid, dessinée dans le front** | C. PlantUML dessiné par un serveur |
|---|---|---|---|
| Ce que voit le formateur | Le texte du diagramme | Le diagramme dessiné, prêt à projeter | Le diagramme dessiné |
| Fidélité UML | Forte | Moyenne : un diagramme d'activité devient un organigramme (`flowchart`) | Forte |
| Coût | Petit | Moyen : une dépendance front, un champ par schéma, une règle | Élevé : serveur Java dans `compose.yaml` ; le site public plantuml.com est exclu, il ferait sortir les contenus |
| Risque (OWASP LLM05) | Aucun : du texte | Du SVG construit à partir d'un texte du LLM : à confiner | Du SVG venu d'un serveur |

## Décision

**Option B.**

| Sujet | Décision |
|---|---|
| Notation | Mermaid, types fermés : `flowchart` (activité, organigramme, topologie), `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`, `erDiagram` |
| Schémas | Champs facultatifs, en source Mermaid : `statementDiagram` et `solutionDiagram` dans un exercice (`ExerciseProposal`, `Exercise`), `diagram` dans une section de la matière (`TeachingMethodContentSection`). Le texte de l'énoncé et du corrigé reste obligatoire : il explique le diagramme |
| Prompt | Le corrigé suit la nature de la notion : du code, un diagramme ou une réponse rédigée. Niveau 1 : l'apprenant « reconnaît la notion et lit un exemple qui l'utilise ». Un diagramme quand la notion se dessine, jamais pour décorer |
| Règle du domaine | `DIAGRAM_INVALID` (pure, sans Mermaid) : le diagramme commence par un type de la liste fermée, fait au plus 2 000 caractères, ne contient ni directive `%%{`, ni ligne `click`. Le message donne la position (exercice ou section), jamais le texte du LLM |
| Dessin | Dans le front seulement. `mermaid` chargé à la demande (`import()` dynamique), initialisé une fois avec `startOnLoad: false`, `securityLevel: 'strict'`, `htmlLabels: false`. Le SVG obtenu, à la taille de son `viewBox`, est affiché par `<img [src]>` avec une URL `data:image/svg+xml` : rien à libérer quand la fiche change |
| Diagramme illisible | Le front affiche sa source dans un bloc `<pre>`, avec « Diagramme illisible, source affichée ». La génération n'échoue pas : la syntaxe complète n'est vérifiable qu'avec un DOM |
| Fiches enregistrées | Rien à migrer : les champs sont facultatifs |

## Justification

- **Mermaid plutôt que PlantUML** : il se dessine dans le navigateur, sans serveur ni appel externe. La perte de fidélité UML est acceptée : le formateur voit le dessin, ce qui compte pour la séance.
- **Des champs à part plutôt qu'un bloc ```mermaid dans le texte** : le schéma Zod et la règle du domaine savent où est le diagramme ; le texte reste du texte, affiché par interpolation.
- **`<img>` plutôt que l'insertion du SVG dans la page** : la règle du front interdit `innerHTML` et `bypassSecurityTrust*` pour un texte du LLM (OWASP LLM05). Une image SVG n'exécute aucun script et ne charge aucune ressource externe ; Angular accepte les URL `data:` sans contournement. `securityLevel: 'strict'` encode déjà le HTML des libellés : l'image est une deuxième barrière.
- **`htmlLabels: false`** : des libellés en texte SVG, sans HTML, s'affichent dans une image et restent simples à expliquer.
- **Une règle légère côté API** : faire tourner Mermaid dans l'API demanderait un DOM simulé, une dépendance de plus. La liste fermée des types et l'interdiction de `%%{` et `click` suffisent à la sécurité ; la syntaxe fine est rattrapée par l'affichage de la source.
- **Chargement à la demande** : le paquet est gros (environ 130 Mo décompressé sur npm, une partie seulement est chargée). Il n'est téléchargé que si une génération contient un diagramme.

## Conséquences

### Positives

- Les notions qui se dessinent ont enfin des exercices et une matière adaptés, en DEV comme en NET.
- Le diagramme est prêt à projeter ou à imprimer : une image s'imprime comme le reste.
- Les chapitres d'un support généré ([ADR-0010](0010-generation-support-de-cours.md)) reçoivent les mêmes champs, puisqu'ils partagent `Exercise`.

### Négatives et risques

- Une dépendance front de plus, lourde : chargée à la demande, jamais dans le bundle initial.
- Un diagramme d'activité UML devient un organigramme : nœuds de début et de fin approximatifs.
- Un diagramme peut être illisible : le formateur voit alors sa source, et le corrige à la main.
- Le LLM peut abuser des diagrammes : le prompt les réserve aux notions qui se dessinent.
- Les tests Vitest (jsdom) ne peuvent pas dessiner : le dessin passe par un service `DiagramRenderer` remplacé par un faux dans les tests.

## Règles d'implémentation

1. `packages/schemas` : `DiagramSourceSchema` (texte non vide, au plus 2 000 caractères) et la liste `DIAGRAM_TYPES` ; champs facultatifs dans `ExerciseProposal`, `Exercise` et `TeachingMethodContentSection`.
2. Domaine : `checkDiagrams` dans `teaching-method-rules.ts`, règle `DIAGRAM_INVALID`, position `{ exercise }` ou `{ section }`, message sans texte du LLM.
3. Prompt de la fiche méthode, en trois règles :
   - **Quand dessiner** : un diagramme seulement si la notion se comprend mieux dessinée (enchaînement d'étapes, décision, échanges entre acteurs, structure de classes ou de tables, états, topologie), jamais pour décorer. Dans la matière, un diagramme au plus par section, expliqué par le texte de la section.
   - **Exercices** : leur forme suit la nature de la notion. Une notion qui se programme donne du code ; une notion qui se dessine donne un diagramme à lire (énoncé) ou à produire (corrigé), le texte du corrigé expliquant ses choix ; sinon une réponse rédigée. Le niveau 1 lit « un exemple » (code ou diagramme), plus « du code ».
   - **Format** : source Mermaid seule, sans balises ```, première ligne parmi les types fermés, libellés courts en français, ni `%%{`, ni `click`, ni `style`, au plus 2 000 caractères. Un court exemple de diagramme d'activité en `flowchart TD` (début, action, décision avec gardes, fin) montre la correspondance avec l'UML.
4. Front : `DiagramRenderer` (seul fichier qui importe `mermaid`), composant `app-diagram` (image ou source en repli) ; aucun `innerHTML`, aucun `bypassSecurityTrust*`.
5. Dépendance : `mermaid` 12.4.x dans `apps/web` seulement.
6. Tests : la règle du domaine, les schémas (fiche ancienne sans diagramme lue), le prompt, le repli du composant avec un faux `DiagramRenderer`.

## Liens

- [ADR-0006](0006-parcours-generation.md) — parcours de génération, exercices (révision du 2026-12-15)
- [ADR-0010](0010-generation-support-de-cours.md) — chapitres d'un support généré
- Documentation Mermaid : https://mermaid.js.org/config/usage.html, https://mermaid.js.org/config/schema-docs/config.html
