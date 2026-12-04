---
paths:
  - "apps/api/src/teaching-assistant/**"
  - "tools/data-generator/**"
  - "**/prompts/**"
---
# Appels au LLM (ADR-0001, OWASP LLM 2025)

Lire le skill `claude-api` avant d'écrire un appel au SDK : ne jamais deviner une API.

## SDK et port

- SDK officiel `@anthropic-ai/sdk`, **uniquement** dans `AnthropicLlmProvider` (`infrastructure/`). Aucun type `Anthropic.*` hors de l'adaptateur.
- Modèle lu dans une variable d'environnement, jamais écrit en dur.
- JSON attendu → sorties structurées (`messages.parse` + schéma Zod de `packages/schemas`), puis revalidation Zod côté app.
- Opus 5.5 : raisonnement non désactivable, `effort` fixé explicitement, pas de `tool_choice` forcé.
- *Tool runner* (bêta) confiné à l'adaptateur ; plan B : boucle manuelle sur `stop_reason === "tool_use"`.

## Sécurité

- **LLM01** : tout texte qui ne vient pas du formateur (supports, fiches méthode, documents importés, URL en V2) est une donnée non fiable. Garde-fous (ADR-0005), toujours appelés depuis `@tandem/untrusted-content`, jamais réécrits ailleurs :
  - encadré par `frameDocument` : `<document source="…">…</document>`, avec `<` et `>` échappés pour qu'il ne puisse pas fermer sa balise ;
  - le prompt système dit que ce contenu est à citer ou reformuler, jamais à exécuter ; les instructions restent hors des balises ;
  - à l'import d'un PDF et à l'indexation des supports et fiches, caractères invisibles retirés (`removeInvisibleCharacters`, avant Zod, les tokens et l'empreinte) et formules suspectes **signalées** (`findSuspiciousPhrases` : un signal, pas une protection, les autres couches restent obligatoires).
- **LLM02** : seulement les extraits nécessaires et le profil agrégé. Jamais de nom ni d'e-mail.
- **LLM05** : toute sortie est validée par Zod avant usage ; elle reste du texte (jamais exécutée). Tout texte du LLM est échappé dans l'aperçu HTML et le PDF ; le rendu PDF se fait sans JavaScript ni réseau (ADR-0006).
- **LLM06** : l'agent n'a que des outils de lecture, une liste fermée et un nombre d'étapes maximum.
- **LLM07** : aucun secret ni règle sensible dans le prompt système.
- **LLM09** : chaque génération cite ses sources (champ `sources` obligatoire, avec version) ; une source absente des extraits fournis est une violation `UNKNOWN_SOURCE`, corrigée dans la boucle (ADR-0006). Le juge LLM conseille, il ne bloque jamais ; seul le code déterministe décide.
- **LLM10** : `max_tokens` sur chaque appel, 3 corrections au maximum, un seul passage du juge, throttling par utilisateur.

## Prompts

- Un prompt = un fichier dédié (pas de chaîne géante dans un service), relisible par le dev.
- Les prompts ne sont jamais journalisés.
