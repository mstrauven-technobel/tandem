---
paths:
  - "**/domain/**"
---
# Domaine

`domain/` contient les règles du métier (durées d'un plan, sources citées, couverture des exercices…), écrites en TypeScript pur et testées sans base ni LLM. Le nom dit **ce que c'est**, pas qui l'utilise : une règle utilisée par une seule action y va aussi, et un code partagé qui n'est pas une règle métier n'y va pas ([ADR-0015](../../docs/adr/0015-structure-du-back.md)).

- **Zéro dépendance** : pas d'import de NestJS, Prisma, SDK Anthropic, ChromaDB, ni de `infrastructure/`. Seulement TypeScript (et Zod si la règle vient du canevas partagé).
- Pas de décorateurs, pas d'I/O, pas de `Date.now()` caché : l'heure et les identifiants sont passés en paramètre.
- Les invariants sont vérifiés dans l'agrégat (ex. `LessonPlan`), pas dans les contrôleurs ni les prompts.
- Une validation retourne la **liste de toutes les erreurs** (utile à la boucle de correction du LLM), pas seulement la première.
- Chaque règle métier du recap (section « Règles métier ») a ses tests unitaires, avec un cas valide et un cas limite.
