# Décisions d'architecture (ADR)

Une décision structurante = un fichier `NNNN-titre.md`, rédigé une fois la décision prise d'un commun accord : le dev pose son analyse, Claude la challenge.

| N° | Décision | Statut |
|---|---|---|
| [0001](0001-choix-sdk-llm.md) | SDK officiel Anthropic derrière le port `LlmProvider` (pas le Vercel AI SDK) | Accepté |
| [0002](0002-version-sdk-mcp.md) | SDK MCP v2 (`@modelcontextprotocol/server` et `/client`), stdio et Streamable HTTP | Accepté |
