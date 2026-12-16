# Sorties structurées

> Demander au LLM un objet JSON d'une forme fixée par un schéma Zod, puis le vérifier avec ce même schéma. Toutes les générations de Tandem passent par là (fiche méthode, plan de cours), comme les scripts d'évaluation. Les règles métier viennent après : voir la [boucle évaluateur-optimiseur](boucle-evaluateur-optimiseur.md).

## 1. Pourquoi

Un LLM répond par défaut en texte libre. Tandem a besoin d'**objets** : une fiche méthode avec ses étapes minutées, ses sources, ses exercices. Le code doit pouvoir additionner des durées, vérifier une source, enregistrer en base, afficher à l'écran.

| Option | Problème |
|---|---|
| Texte libre, découpé par expressions régulières | Fragile : une virgule ou un titre différent casse le découpage |
| « Réponds en JSON » dans le prompt seulement | Le LLM obéit souvent, pas toujours : JSON mal fermé, champ renommé, texte autour (« Voici la fiche : … ») |
| **Sortie structurée + contrôle Zod** (retenu) | L'API contraint le modèle à produire un JSON qui suit le schéma ; Tandem le revérifie quand même avec Zod |

Sans cette notion, chaque génération pourrait planter au moment de lire la réponse, ou pire : enregistrer un objet incomplet.

## 2. À quoi elle sert dans l'app

| Appel | Schéma demandé | Où |
|---|---|---|
| Fiche méthode (`POST /teaching-methods`) | `TeachingMethodProposalSchema`, avec ou sans exercices | `GenerateTeachingMethod` |
| Plan de cours | `LessonPlanProposalSchema` | `generate-lesson-plan.ts` |
| Corrections de la boucle (au plus 3) | Le même schéma que la première demande | `generateWithCorrections` |
| Scripts d'évaluation (RAG avec / sans, hostile) | Une réponse, une note de juge | `apps/api/src/scripts/` |

Le formateur ne voit jamais de JSON : il voit une fiche. La sortie structurée est ce qui permet au front de l'afficher champ par champ.

## 3. Comment ça marche

1. **Un schéma Zod décrit la réponse attendue.** Il vit dans `packages/schemas`, partagé par l'API et le front.
2. **Le cas d'usage pose sa demande au port `LlmProvider`** : instructions, message, schéma, plafond de tokens (`generateObject`).
3. **L'adaptateur Anthropic convertit le schéma Zod en JSON Schema** (`toOutputFormat`) et l'envoie dans `output_config.format`. L'API Anthropic contraint alors la génération : le modèle ne peut produire que du JSON qui suit ce schéma.
4. **L'adaptateur regarde pourquoi la réponse s'est arrêtée** (`stop_reason`) : refus du modèle → `REFUSED`, plafond de tokens atteint → `TRUNCATED` (un JSON coupé n'est pas exploitable).
5. **Il revérifie tout avec Zod** (`JSON.parse` puis `safeParse`). Échec → `INVALID_OUTPUT`. Succès → un objet **typé** (`TeachingMethodProposal`) rendu au cas d'usage.
6. **Les règles métier passent ensuite** (durées, méthode permise, sources fournies) : c'est la boucle évaluateur-optimiseur, pas la sortie structurée.

Pourquoi revérifier si l'API contraint déjà ? Deux raisons :

- **Tout ne passe pas dans le JSON Schema envoyé.** Le SDK retire les bornes que l'API n'accepte pas (longueurs, minimum…) et les met dans la description : le modèle les lit, mais rien ne l'y oblige. Zod, lui, les vérifie.
- **Ne jamais faire confiance à une sortie de LLM** (OWASP LLM05, traitement non sûr des sorties). Le contrôle est le nôtre, quel que soit le fournisseur.

### Forme contre règles métier

Le schéma vérifie la **forme** seulement : `durationMin` est un nombre, `sources` est une liste. Que la somme des durées fasse bien 30 minutes, ou qu'une source existe vraiment, ce sont des **règles du domaine**. La différence compte :

| Erreur | Détectée par | Conséquence |
|---|---|---|
| Champ manquant, mauvais type | Zod (sortie structurée) | `INVALID_OUTPUT` : l'appel échoue, HTTP 502 |
| Total des durées faux, source inventée | Règles du domaine | Violation renvoyée au LLM pour correction |

Une source inventée n'est donc **pas** une erreur Zod (commentaire de `GenerationSourceSchema`) : le LLM peut la corriger si on lui dit laquelle.

## 4. Bibliothèque choisie et pourquoi

| Brique | Version | Rôle |
|---|---|---|
| Zod | 4 (`^4.6.7`) | Schémas partagés, types déduits (`z.infer`), contrôle à l'arrivée |
| SDK Anthropic | `1.18.0` | `output_config.format` et l'aide `zodOutputFormat` (Zod → JSON Schema) |

Alternatives écartées :

- **Vercel AI SDK** (`generateText` + `Output.object`) : fait la même chose pour plusieurs fournisseurs, mais avec un temps de retard sur les fonctions propres à Claude. Écarté dans l'[ADR-0001](../adr/0001-choix-sdk-llm.md).
- **`tool_choice` forcé** (faire « appeler un outil » au modèle pour obtenir ses arguments en JSON) : ancienne astuce, refusée par Opus 5.5 ; l'ADR-0001 retient les sorties structurées.
- **`client.messages.parse()`** du SDK (prévu par l'ADR-0001) : il lit le texte avant qu'on puisse voir un refus ou une réponse coupée, et signale les deux comme « JSON invalide ». L'adaptateur utilise donc `create()` et fait lui-même le contrôle Zod, pour distinguer `REFUSED`, `TRUNCATED` et `INVALID_OUTPUT`.

Le port `LlmProvider` ne parle que Zod, jamais Anthropic : un autre fournisseur en V3 n'aurait qu'à écrire son propre adaptateur.

## 5. Exemple concret et simple

Un formateur demande une fiche méthode sur « les boucles `for` » pour une séance de 30 minutes, sans exercices.

**Entrée du port** (raccourcie) :

```ts
{
  instructions: "Tu proposes une fiche méthode…",
  input: "Notion : les boucles for. Durée : 30 min. <document source=…>…</document>",
  schema: teachingMethodProposalSchemaFor(false), // sans le champ `exercises`
  maxTokens: 16_000,
}
```

**Envoyé à l'API** (extrait du JSON Schema produit par `toOutputFormat`) :

```json
{
  "type": "object",
  "properties": {
    "methodCode": { "type": "string" },
    "steps": { "type": "array", "items": { "type": "object",
      "properties": { "title": {…}, "durationMin": { "type": "number" }, "instructions": {…} } } },
    "content": { "type": "array", "items": { … "sources": { "type": "array", "items": { "anyOf": [ … ] } } } }
  },
  "additionalProperties": false
}
```

L'union `MATERIAL | DOCUMENT` des sources devient un `anyOf`, la forme que l'API accepte.

**Réponse du modèle**, déjà conforme :

```json
{
  "methodCode": "LIVE_CODING",
  "title": "Écrire sa première boucle for en direct",
  "justification": { "text": "Le groupe débute…", "sources": [] },
  "steps": [
    { "title": "Démonstration", "durationMin": 10, "instructions": "…" },
    { "title": "À vous", "durationMin": 15, "instructions": "…" },
    { "title": "Récap", "durationMin": 5, "instructions": "…" }
  ],
  "materials": ["Projecteur", "VS Code"],
  "variant": "…",
  "content": [
    { "title": "Syntaxe", "text": "…",
      "sources": [{ "kind": "MATERIAL", "materialId": "dev-loops", "version": 1, "sectionId": "concept-for-loop" }] }
  ]
}
```

**Sortie de l'adaptateur** : cet objet, typé `TeachingMethodProposal`. Les règles du domaine vérifient ensuite que 10 + 15 + 5 = 30 et que la source `dev-loops` / `concept-for-loop` faisait bien partie des extraits fournis.

**Si le modèle avait renvoyé** `"durationMin": "10 min"` (une chaîne) : impossible en principe grâce à la contrainte de l'API, et rattrapé de toute façon par Zod → `INVALID_OUTPUT`.

## 6. Schéma

```mermaid
sequenceDiagram
    participant UC as Cas d'usage<br/>(GenerateTeachingMethod)
    participant AD as AnthropicLlmProvider
    participant API as API Anthropic
    participant D as Règles du domaine

    UC->>AD: generateObject(instructions, input, schéma Zod, maxTokens)
    AD->>AD: toOutputFormat : Zod → JSON Schema
    AD->>API: messages.create(output_config.format)
    API-->>AD: JSON contraint par le schéma + stop_reason
    alt stop_reason = refusal
        AD-->>UC: LlmProviderError REFUSED
    else stop_reason = max_tokens
        AD-->>UC: LlmProviderError TRUNCATED
    else JSON illisible ou hors schéma Zod
        AD-->>UC: LlmProviderError INVALID_OUTPUT
    else conforme
        AD-->>UC: objet typé TeachingMethodProposal
        UC->>D: règles métier (durées, sources…)
    end
```

## 7. Dans le code

| Fichier | Rôle |
|---|---|
| [llm-provider.ts](../../apps/api/src/teaching-assistant/application/llm-provider.ts) | Le port : `StructuredOutputRequest`, `generateObject`, les 4 codes d'erreur fermés |
| [anthropic-llm-provider.ts](../../apps/api/src/teaching-assistant/infrastructure/anthropic-llm-provider.ts) | L'adaptateur : `toOutputFormat`, `output_config.format`, `stop_reason`, `parseAnswer` |
| [teaching-method-proposal.ts](../../packages/schemas/src/teaching-method-proposal.ts) | Le schéma de la fiche, et `teachingMethodProposalSchemaFor` (exercices exigés ou absents) |
| [generation-errors.ts](../../apps/api/src/teaching-assistant/presentation/generation-errors.ts) | Code d'erreur → statut HTTP (422 refus, 502 sortie inutilisable, 503 indisponible) |
| [fake-llm-provider.ts](../../apps/api/src/teaching-assistant/testing/fake-llm-provider.ts) | Le faux des tests : il applique le même contrôle Zod que l'adaptateur |
| [anthropic-llm-provider.test.ts](../../apps/api/src/teaching-assistant/infrastructure/anthropic-llm-provider.test.ts) | Bornes revérifiées, JSON invalide, refus, réponse coupée, `anyOf` des unions |

**Questions probables du jury :**

- *Si l'API garantit le schéma, pourquoi Zod derrière ?* — Le JSON Schema envoyé est allégé (bornes déplacées dans la description), et une sortie de LLM ne doit jamais être crue sur parole (OWASP LLM05). Le test « still checks the bounds the API cannot enforce » le montre : `{"value":0}` passe l'API mais échoue sur `min(1)`.
- *Pourquoi `create()` et pas `parse()` du SDK ?* — `parse()` confond un refus, une réponse coupée et un JSON faux. Avec `create()`, on lit `stop_reason` d'abord et on renvoie trois erreurs distinctes, donc trois statuts HTTP différents.
- *Comment empêcher le LLM d'ajouter des exercices non demandés ?* — Par le schéma, pas seulement le prompt : `teachingMethodProposalSchemaFor(false)` retire le champ, et `strictObject` refuse tout champ en trop.
- *Pourquoi une source inventée n'est-elle pas une erreur Zod ?* — Zod vérifie la forme. L'existence de la source est une règle métier : la renvoyer au LLM comme violation lui permet de corriger, au lieu de faire échouer tout l'appel.
- *Et si on change de fournisseur ?* — Le port ne connaît que Zod. Un nouvel adaptateur convertit le schéma vers le format de son fournisseur et garde le même contrôle Zod.

## 8. Limites

- **Pas de nouvelle tentative sur `INVALID_OUTPUT`** : l'appel échoue et le formateur relance. La boucle de correction ne traite que les violations métier.
- **Une réponse coupée est perdue et facturée** : le plafond (`maxTokens`, 16 000 pour la fiche) doit rester assez haut ; le coût est quand même journalisé.
- **La contrainte de l'API a ses limites** : tous les mots-clés de JSON Schema ne sont pas acceptés, d'où les transformations du SDK (`oneOf` → `anyOf`, bornes dans la description). Un schéma très complexe pourrait être refusé par l'API.
- **Un JSON conforme peut être faux** : une forme valide ne dit rien de la vérité du contenu. C'est le rôle des règles du domaine, des sources citées, et de la validation finale par le formateur.
