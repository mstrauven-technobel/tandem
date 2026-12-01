# Décisions d'architecture (ADR)

Une décision structurante = un fichier `NNNN-titre.md`, rédigé une fois la décision prise d'un commun accord : le dev pose son analyse, Claude la challenge.

| N° | Décision | Statut |
|---|---|---|
| [0001](0001-choix-sdk-llm.md) | SDK officiel Anthropic derrière le port `LlmProvider` (pas le Vercel AI SDK) | Accepté |
| [0002](0002-version-sdk-mcp.md) | SDK MCP v2 (`@modelcontextprotocol/server` et `/client`), stdio et Streamable HTTP | Accepté |
| [0003](0003-sources-profil-groupe.md) | Profil de groupe : persona + saisie à cocher en V1, questionnaire apprenant en bonus, test en V2, CV abandonné | Accepté |
| [0004](0004-canevas-et-decoupage-rag.md) | Canevas des supports en sections typées ; une section = un morceau indexé (512 tokens max, jamais tronqué) | Accepté |
