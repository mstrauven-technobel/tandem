# ADR-0001 — SDK d'accès au LLM

- **Statut :** accepté
- **Date :** 2026-11-30
- **Révision :** 2026-11-30, LLM local retiré de la feuille de route (voir Contexte)

## Contexte

Tandem appelle un LLM dans trois situations : les workflows (méthode, plan de cours) qui produisent du JSON validé par Zod, l'agent des questions libres qui choisit ses outils, et le générateur de données fictives.

La feuille de route prévoit :

- **V1** : Claude, via l'API Anthropic, avec une clé API payante. Données fictives uniquement.
- **V3** : données réelles, avec un fournisseur sous contrat (hébergement UE, pas d'entraînement sur les données, accord de sous-traitance RGPD). Le fournisseur reste à choisir avec Technobel : Anthropic sous contrat, Claude via un cloud en région UE, ou un autre fournisseur.

**Pas de LLM local.** Il était prévu pour les supports confidentiels. Les entretiens l'ont écarté : les deux formateurs externes interrogés donnent déjà leurs supports à une IA, de façon encadrée, sous licence entreprise. Un LLM local coûterait un serveur GPU, de la maintenance et une qualité moindre en sortie structurée et en appel d'outils, pour un besoin que le terrain n'exprime pas.

Deux SDK TypeScript étaient envisagés : le SDK officiel Anthropic et le Vercel AI SDK, qui sert de couche multi-fournisseur.


## Options

| Critère | SDK Anthropic (`@anthropic-ai/sdk`) | Vercel AI SDK (`ai` v7 + `@ai-sdk/anthropic`) |
|---|---|---|
| Sortie JSON validée par Zod | `client.messages.parse()` | `generateText` + `Output.object` |
| Boucle d'outils de l'agent | *Tool runner* avec outils Zod (`betaZodTool`), **en bêta** | Boucle intégrée, stable |
| Fonctions propres à Claude (cache de prompt, effort, *fallbacks* en cas de refus) | Accès direct, dès leur sortie | Via des options propres au fournisseur, avec un temps de retard possible (ex. le ticket [vercel/ai#12298](https://github.com/vercel/ai/issues/12298) sur l'ancien paramètre `output_format`) |
| Changer de fournisseur | Il faut écrire un adaptateur | Natif |
| Intégration NestJS | CommonJS et ESM | ESM uniquement, Node 22 minimum (compatible avec Node 24, mais une configuration de plus) |

## Décision

**SDK officiel Anthropic (`@anthropic-ai/sdk`), derrière le port `LlmProvider`.**

## Justification

1. **La V1 n'a qu'un fournisseur.** Le seul atout décisif du Vercel AI SDK, le multi-fournisseur, ne sert pas avant la V3.
2. **Accès direct à Claude.** Les sorties structurées, le cache de prompt, l'effort et la gestion des refus arrivent sans couche intermédiaire, avec la documentation officielle.
3. **Une abstraction qu'on maîtrise.** Le port `LlmProvider` respecte la règle d'architecture « un port = un remplacement prévu » : le fournisseur sous contrat de la V3 n'est pas forcément Anthropic. Il sert aussi aux tests, avec un faux fournisseur. C'est notre code : on peut l'expliquer et le tester.
4. **Expérience de l'équipe.** On connaît déjà l'API Anthropic. Un SDK de moins à apprendre dans un projet de deux semaines.

## Conséquences

**Positives**

- Le domaine et les cas d'usage ne dépendent pas d'Anthropic : on peut les tester avec un faux `LlmProvider`, sans réseau ni coût.
- La documentation existante reste valable.

**Négatives et risques**

- **Fournisseur de la V3 inconnu.** Il dépend du contrat que Technobel acceptera. Si ce n'est pas Anthropic, il faudra écrire un second adaptateur et revérifier la qualité des sorties structurées et des appels d'outils.
- **Aucune option pour un support qui ne peut sortir sous aucun contrat.** Ce cas est hors périmètre. S'il apparaît, on rouvre cette décision.
- **Le *tool runner* est en bêta.** Son API peut changer. On le confine dans l'adaptateur. S'il casse, on le remplace par une boucle manuelle (`while stop_reason === "tool_use"`) sans toucher au reste.

## Règles d'implémentation

- **Le port parle métier, pas Anthropic.** `LlmProvider` expose des opérations de niveau application, par exemple « générer un objet conforme à ce schéma Zod » ou « répondre avec ces outils, au plus N étapes ». Aucun type `Anthropic.*` ne sort de l'adaptateur. Sinon, le port ne protège de rien et un second adaptateur devient impossible.
- **Un seul adaptateur en V1**, `AnthropicLlmProvider`, dans la couche infrastructure du module `teaching-assistant`.
- **Le modèle est configurable** par variable d'environnement, jamais écrit en dur. Le choix entre Haiku 5.5, Sonnet 5.5 et Opus 5.5 au maximum se fait après tests et fera l'objet d'un ADR séparé.
- **Avec Opus 5.5 :** pas de désactivation du raisonnement, effort à fixer explicitement (le défaut est `medium`) et pas de `tool_choice` forcé. Pour obtenir du JSON, on utilise les sorties structurées.
- **Clé API** uniquement via `.env` et `ConfigModule`, jamais dans le code, le front ni une image Docker (OWASP A02).
- **Limites de consommation** (OWASP LLM10) : `max_tokens`, 3 corrections au maximum, plafond de dépense dans la console Anthropic.

## Liens

- [Récapitulatif du projet](../recap-copilote-pedagogique.md) : sections « Ports prévus », « Technologie » et « Versions »
- [ADR-0002 — Version du SDK MCP](0002-version-sdk-mcp.md)
- [Entretiens du 30/11/2026](../entretiens/synthese.md) (guides dans `docs/entretiens/`)
