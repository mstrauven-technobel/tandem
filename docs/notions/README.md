# Notions

Une notion technique livrée par document, expliquée pour le jury.

| Notion | En une ligne |
|---|---|
| [Recherche sémantique](recherche-semantique.md) | Embeddings calculés localement et base vectorielle ChromaDB pour retrouver la section qui répond à une question, mesurée par un jeu d'évaluation (partie « R » du RAG) |
| [Préremplissage par persona](preremplissage-par-persona.md) | Un groupe type, défini par le parcours d'entrée, converti en effectifs par la méthode des plus forts restes pour préremplir le profil de groupe, avec le seuil des minorités et les prérequis directs |
| [Boucle évaluateur-optimiseur](boucle-evaluateur-optimiseur.md) | Le LLM propose, des règles pures du domaine vérifient (dont les sources citées), le LLM corrige avec les règles violées, au plus 3 fois ; le formateur valide la fiche avec ses erreurs restantes |
| [MCP](mcp.md) | Un serveur MCP en lecture seule partage les supports et le référentiel entre deux clients : Claude Desktop (stdio) et l'API elle-même (Streamable HTTP, jeton, port `CourseMaterialSearch`), avec les extraits encadrés comme donnée |
| [Sorties structurées](sorties-structurees.md) | Le LLM répond par un objet JSON contraint par un schéma Zod converti en JSON Schema ; l'adaptateur distingue refus, réponse coupée et sortie hors schéma, et revérifie tout avec Zod avant les règles métier |
| [Prompt injection et garde-fous](prompt-injection.md) | Défenses en couches contre les ordres cachés dans un texte : caractères invisibles retirés, formules suspectes signalées, extraits encadrés par `<document>`, prompt système, règles du domaine, affichage échappé ; mesurées par un jeu hostile de 22 cas avec mot témoin (22/22) |
| [Secrets et données personnelles](secrets-et-donnees-personnelles.md) | Secrets dans `.env` hors Git, vérifiés par Zod au démarrage ; profils agrégés en valeurs fermées sans minorité reconnaissable, envoyés au LLM par liste blanche, isolés par formateur, purgés 3 mois après la session ; logs sans contenu |
| [Tokens et coût d'un appel](tokens-et-cout.md) | Les tokens d'entrée et de sortie lus dans la réponse de l'API, multipliés par le prix du modèle, journalisés à chaque appel (ratés compris) ; le pire cas borné par `max_tokens`, 3 corrections et le quota |
| [Évaluation avec et sans RAG](evaluation-llm-avec-sans-rag.md) | Le LLM répond aux questions du jeu d'évaluation sans puis avec les sections trouvées ; un LLM juge note chaque réponse de 1 à 5 face à la section attendue, à l'aveugle (3,20 → 4,50 / 5) |
