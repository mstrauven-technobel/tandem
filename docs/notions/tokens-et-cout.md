# Tokens et coût d'un appel

> Un LLM se paie au token : ce qu'on lui envoie et ce qu'il écrit. Tandem lit les tokens de chaque appel dans la réponse de l'API, en déduit un coût estimé en dollars, le journalise, et borne le pire cas (plafond de tokens, nombre de corrections, quota). Les tokens du modèle d'embeddings local, gratuits mais limités à 512, sont traités dans la [recherche sémantique](recherche-semantique.md).

## 1. Pourquoi

Un **token** est un morceau de texte, souvent un bout de mot : « boucle » peut faire un ou deux tokens, une accolade un token. Un LLM ne lit et n'écrit que des tokens, et le fournisseur facture :

- les **tokens d'entrée** : le prompt système, la demande, les extraits ;
- les **tokens de sortie** : la réponse, **raisonnement compris** (les modèles de Tandem réfléchissent avant de répondre, et cette réflexion est facturée comme de la sortie).

La sortie coûte cinq fois plus cher que l'entrée chez Anthropic. Sans suivi, trois problèmes :

| Problème | Conséquence |
|---|---|
| On ne sait pas ce que coûte une fiche méthode | Impossible de choisir un modèle (Haiku, Sonnet, Opus) sur des faits, ou de chiffrer le projet pour Technobel |
| Une boucle de correction ou un script qui s'emballe | La facture monte sans que personne le voie avant la fin du mois |
| Une réponse coupée ou refusée | Elle est facturée aussi, alors qu'elle ne sert à rien : invisible si on ne compte que les succès |

## 2. À quoi elle sert dans l'app

| Où | Ce qui est compté ou borné |
|---|---|
| Chaque appel au LLM (`AnthropicLlmProvider.generateObject`) | Tokens d'entrée et de sortie lus dans `usage`, coût estimé, journalisés |
| Chaque fiche méthode ou plan de cours | Au plus 16 000 tokens de sortie par appel (`max_tokens`), au plus 4 appels (1 proposition + 3 corrections) |
| Le contexte envoyé | 6 sections de supports, 3 morceaux de PDF, 3 fiches méthode au plus |
| Chaque formateur | 20 générations par heure, 100 pour toute l'API ([ADR-0014](../adr/0014-quota-generations-par-formateur.md)) |
| La console Anthropic | Plafond de dépense mensuel, dernier filet de sécurité |

Le formateur ne voit pas ces chiffres : ils servent au dev et à l'exploitant, dans les logs de l'API.

## 3. Comment ça marche

1. **L'API compte, pas nous.** Chaque réponse de l'API Anthropic contient `usage.input_tokens` et `usage.output_tokens`. Ce sont les chiffres facturés. Tandem ne recompte pas avec un tokenizer à lui : le découpage en tokens dépend du modèle, et l'API est la seule source exacte.
2. **Le coût est une multiplication.** Les prix sont donnés par million de tokens. Pour un appel :

   ```
   coût ($) = (tokens d'entrée × prix d'entrée + tokens de sortie × prix de sortie) / 1 000 000
   ```

   La table des prix (`PRICES_PER_MILLION_TOKENS`) est dans l'adaptateur, une ligne par modèle autorisé :

   | Modèle | Entrée ($ / M) | Sortie ($ / M) |
   |---|---|---|
   | `claude-haiku-5-5` | 0,10 | 0,50 |
   | `claude-sonnet-5-5` | 2 | 10 |
   | `claude-opus-5-5` | 4 | 20 |

   Prix publics d'Anthropic relevés en novembre 2026 (commentaire du code). C'est une **estimation** : la facture reste la référence.
3. **Journaliser chaque appel, avant de regarder la réponse.** Le log est écrit juste après la réponse, **avant** les contrôles de refus, de coupure et de schéma : un appel raté est facturé, il doit donc apparaître. Le log contient le modèle, l'effort, la raison d'arrêt, les deux nombres de tokens et le coût. Jamais le prompt ni la réponse.
4. **Borner le pire cas.** Le coût d'un appel n'est pas connu d'avance, mais son maximum l'est :
   - `max_tokens` plafonne la sortie de chaque appel (16 000) ;
   - la boucle s'arrête après 3 corrections ([boucle évaluateur-optimiseur](boucle-evaluateur-optimiseur.md)) ;
   - le contexte est limité en nombre d'extraits, ce qui borne l'entrée ;
   - le quota limite le nombre de générations par heure.

## 4. Bibliothèque choisie et pourquoi

Aucune bibliothèque de plus : le **SDK Anthropic** (`1.18.0`, [ADR-0001](../adr/0001-choix-sdk-llm.md)) renvoie déjà `usage` dans chaque réponse. Le calcul est une fonction pure de quelques lignes (`estimateCostUsd`), testée seule. Le log passe par le `Logger` de NestJS.

| Alternative | Pourquoi écartée |
|---|---|
| Compter les tokens nous-mêmes avant l'appel (tokenizer local) | Le tokenizer de Claude n'est pas celui du modèle d'embeddings ; le compte serait faux. Et la sortie, la plus chère, ne se connaît qu'après |
| Route de comptage de l'API (`count_tokens`) avant chaque appel | Un aller-retour de plus par appel, pour une information que la réponse donne de toute façon |
| Outil d'observabilité LLM (Langfuse, Helicone…) | Nouvelle dépendance et nouveau service, et les prompts partiraient chez un tiers de plus. Surdimensionné pour la V1 |
| Lire le coût sur la console Anthropic seulement | Total par jour, pas par appel : impossible de savoir quelle génération a coûté quoi |

## 5. Exemple concret et simple

Un formateur demande une fiche méthode de 30 minutes sur « les boucles `for` » pour son groupe Dev de 12 apprenants. Le modèle configuré est `claude-sonnet-5-5`. Les nombres ci-dessous sont **illustratifs** : les vrais se lisent dans les logs.

**Premier appel** : le prompt système, la demande, le profil du groupe, 3 fiches méthode et 6 extraits font 6 000 tokens d'entrée. La réponse fait 3 000 tokens de sortie, raisonnement compris.

```
(6 000 × 2 + 3 000 × 10) / 1 000 000 = (12 000 + 30 000) / 1 000 000 = 0,042 $
```

Log de l'API :

```
claude-sonnet-5-5 (medium, end_turn): tokens in=6000 out=3000, estimated cost=$0.0420
```

**Une correction** (le total des durées faisait 35 minutes) : l'entrée est plus longue, car elle reprend la demande, la proposition précédente et la règle violée, soit environ 9 000 tokens. La sortie fait encore 3 000 tokens : 0,048 $. **Total de la fiche : 0,09 $ environ.**

**Le pire cas d'une fiche**, en sortie seulement : 4 appels × 16 000 tokens × 10 $ / M = **0,64 $**. Avec le quota de 20 générations par heure, un formateur ne peut pas dépasser environ 13 $ de sortie par heure sur Sonnet, quoi qu'il fasse.

**Le même premier appel sur Haiku** : (6 000 × 0,10 + 3 000 × 0,50) / 1 000 000 ≈ 0,002 $, soit vingt fois moins. Ces logs servent à décider si l'écart de qualité vaut l'écart de prix.

## 6. Schéma

```mermaid
sequenceDiagram
    participant UC as Génération (fiche méthode)
    participant AD as AnthropicLlmProvider
    participant API as API Anthropic
    participant LOG as Logs de l'API

    UC->>AD: generateObject(…, maxTokens 16 000)
    AD->>API: messages.create(max_tokens)
    API-->>AD: réponse + usage {input_tokens, output_tokens} + stop_reason
    AD->>AD: estimateCostUsd(modèle, entrée, sortie)
    AD->>LOG: modèle, effort, stop_reason, tokens, coût estimé
    alt refus ou réponse coupée
        AD-->>UC: erreur (appel facturé quand même, déjà journalisé)
    else réponse valide
        AD-->>UC: objet typé
        Note over UC: si règle violée : nouvel appel,<br/>3 corrections au plus
    end
```

## 7. Dans le code

| Fichier | Rôle |
|---|---|
| [anthropic-llm-provider.ts](../../apps/api/src/teaching-assistant/infrastructure/anthropic-llm-provider.ts) | `PRICES_PER_MILLION_TOKENS`, `estimateCostUsd`, log après chaque appel |
| [anthropic-llm-provider.test.ts](../../apps/api/src/teaching-assistant/infrastructure/anthropic-llm-provider.test.ts) | Calcul du coût, log d'un appel coupé, aucun prompt dans le log |
| [generation-limits.ts](../../apps/api/src/teaching-assistant/application/generation-limits.ts) | `max_tokens` de chaque génération, nombre d'extraits envoyés |
| [generate-with-corrections.ts](../../apps/api/src/teaching-assistant/application/generation/generate-with-corrections.ts) | `MAX_CORRECTIONS = 3` |
| [generation-lock.ts](../../apps/api/src/teaching-assistant/presentation/generation-lock.ts) | Une génération à la fois par formateur, 20 par heure, 100 au total |

**Questions probables du jury :**

- *Pourquoi ne pas compter les tokens vous-mêmes ?* — Chaque modèle découpe le texte à sa façon, et la sortie n'est connue qu'après l'appel. L'API renvoie les chiffres facturés : c'est la seule source exacte.
- *Pourquoi journaliser avant de vérifier la réponse ?* — Un refus ou une réponse coupée est facturé. Si on journalisait seulement les succès, le coût réel serait sous-estimé. Un test le vérifie sur une réponse coupée.
- *Votre coût est-il exact ?* — Non, c'est une estimation à partir des prix publics de novembre 2026. Si Anthropic change ses prix, le code doit être mis à jour. La facture reste la référence.
- *Combien coûte une fiche, au maximum ?* — En sortie, 4 appels de 16 000 tokens au plus. Sur Sonnet, 0,64 $. Le quota multiplie ce maximum par 20 par heure et par formateur.
- *Pourquoi la sortie coûte-t-elle plus cher que l'entrée ?* — Pour le fournisseur, générer un token demande un passage complet du modèle, un token après l'autre. L'entrée se traite en une fois. Et le raisonnement du modèle compte comme de la sortie.

## 8. Limites

- **Un log, pas un tableau de bord** : aucun total par génération, par formateur ou par jour. Il faut lire les logs pour additionner. Un cumul consultable est la suite naturelle (il demande de décider où le garder, car il serait lié à un formateur).
- **Prix codés en dur** : à mettre à jour à la main si Anthropic change ses tarifs ou si un modèle s'ajoute. Le prix plus élevé de Haiku au-delà de 100 000 tokens d'entrée n'est pas pris en compte (nos prompts en sont loin).
- **Pas de cache de prompt** : le prompt système, identique à chaque appel, est refacturé à chaque fois. Le cache d'Anthropic réduirait ce coût, et le calcul devrait alors compter les tokens lus en cache à part.
- **Les scripts d'évaluation** (`eval:hostile`, `eval:rag-llm`) passent par le même adaptateur et journalisent donc leurs appels, mais n'affichent pas de total en fin de script.
- **Le coût n'est pas montré au formateur** : un choix de la V1, le formateur n'a pas de budget à gérer.
