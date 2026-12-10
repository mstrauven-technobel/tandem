# Décisions d'architecture (ADR)

Une décision structurante = un fichier `NNNN-titre.md`, rédigé une fois la décision prise d'un commun accord : le dev pose son analyse, Claude la challenge.

| N° | Décision | Statut |
|---|---|---|
| [0001](0001-choix-sdk-llm.md) | SDK officiel Anthropic derrière le port `LlmProvider` (pas le Vercel AI SDK), pas de LLM local | Accepté (révisé le 2026-12-09) |
| [0002](0002-version-sdk-mcp.md) | SDK MCP v2 (`@modelcontextprotocol/server` et `/client`), stdio et Streamable HTTP | Accepté |
| [0003](0003-sources-profil-groupe.md) | Profil de groupe : persona (parcours d'entrée, commun à toutes les formations, en proportions) + saisie à cocher en V1, profil optionnel ; import du questionnaire apprenant (basique, puis banque de questions), commanditaire, test et port `GroupProfileSource` en V2 ; CV abandonné | Accepté (révisé le 2026-12-09) |
| [0004](0004-canevas-et-decoupage-rag.md) | Canevas des supports en sections typées ; une section = un morceau indexé (512 tokens max, jamais tronqué) ; ne s'applique pas aux documents importés ; canevas `1.1` (niveau visé des exercices, origine du support) | Accepté (révisé le 2026-12-09) |
| [0005](0005-ingestion-documents-pdf.md) | Ingestion des PDF : unpdf derrière `DocumentExtractor`, découpage hors canevas, collection `reference_documents` hors MCP, garde-fous sur tout contenu non fiable dans `packages/untrusted-content`, retrait logique d'un document, lecture dans un `worker_thread`, limite de texte, PDF interdits de copie refusés, unicité par propriétaire et par formation, attestation d'absence de données personnelles, indexation dans un worker limitée à 120 s et 1 000 morceaux | Accepté (révisé le 2026-12-07) |
| [0006](0006-parcours-generation.md) | Un parcours commun pour trois générations (fiche méthode avec exercices optionnels, plan, support de cours) : correction (3 max.), validation du formateur, impression par le navigateur en V1, `DocumentExporter` en V2, juge LLM hors V1 ; deux tables de sources, violations stockées sans texte du LLM | Accepté (révisé le 2026-12-09) |
| [0007](0007-persistance-modules-hexagonaux.md) | Persistance dans les modules hexagonaux : Prisma directement dans les cas d'usage, sans port ; tests sur une base SQLite temporaire migrée | Accepté |
| [0008](0008-socle-nestjs.md) | Socle de l'API : NestJS 12 (ESM, validation Zod par Standard Schema), injection explicite par `@Inject` sans `emitDecoratorMetadata`, API lancée par `tsx`, pas de compilation en V1 | Accepté |
| [0009](0009-identite-simulee-cookie-signe.md) | Identité simulée en V1 : cookie de session signé (`cookie-parser`, `httpOnly`, `SameSite=Strict`, expiration de 8 h signée), garde globale qui refuse par défaut, formateur revérifié en base, contrôle de l'en-tête `Origin` contre les requêtes forgées, contrôle de l'en-tête `Host` contre le DNS rebinding | Accepté (révisé le 2026-12-08) |
| [0010](0010-generation-support-de-cours.md) | Support de cours généré à partir d'un PDF : sommaire validé, puis chapitres en sections du canevas `1.1`, générés un à un par une file en base traitée dans l'API ; impression, pas d'indexation en V1 | Accepté |
| [0011](0011-detection-ecarts-prerequis.md) | Écarts de prérequis : acquis à partir du niveau 2, niveaux inconnus comptés à part, seules les compétences du profil de groupe prérequises d'une autre sont contrôlées | Accepté |
