---
paths:
  - "**/domain/**"
---
# Domaine

- **Zéro dépendance** : pas d'import de NestJS, Prisma, SDK Anthropic, ChromaDB, ni de `infrastructure/`. Seulement TypeScript (et Zod si la règle vient du canevas partagé).
- Pas de décorateurs, pas d'I/O, pas de `Date.now()` caché : l'heure et les identifiants sont passés en paramètre.
- Les invariants sont vérifiés dans l'agrégat (ex. `LessonPlan`), pas dans les contrôleurs ni les prompts.
- Une validation retourne la **liste de toutes les erreurs** (utile à la boucle de correction du LLM), pas seulement la première.
- Chaque règle métier du recap (section « Règles métier ») a ses tests unitaires, avec un cas valide et un cas limite.
