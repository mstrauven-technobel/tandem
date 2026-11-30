---
paths:
  - "apps/web/**"
---

# Front Angular (apps/web)

- Suivre le skill `angular-developer` (signals, `inject()`, `@if`/`@for`, Signal Forms si v22+, tests Vitest) et sa section « Tandem ».
- UI : **Angular Material uniquement**, pas de Tailwind.
- CSR uniquement en V1.
- Texte venant du LLM : interpolation `{{ }}` seulement, jamais `innerHTML` ni `bypassSecurityTrust*` (OWASP LLM05).
- Profils : listes de choix fermées, pas de champ libre (règles de préservation des données).
- Aucune dépendance ni `ng add` sans accord du dev.
