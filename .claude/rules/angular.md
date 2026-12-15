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

## Structure et noms ([ADR-0017](../../docs/adr/0017-structure-du-front.md))

- Un dossier par fonctionnalité. Un composant qui a son propre `.html` a son dossier, à son nom, sauf s'il est le seul composant de sa fonctionnalité. Pas de `components/`, `services/`, `utils.ts` ni de dossier au nom d'un rôle.
- Pas de `.component.ts` ni `.service.ts`. Cinq suffixes fermés : `-page` (écran d'une route), `-dialog` (ouvert par `MatDialog`), `-api` (rôle : appeler l'API REST ; une route HTTP n'est appelée que par un seul `-api`. Seule exception : `TrainerSession`, qui garde l'état de la session), `-model` (le *model* d'un formulaire à signaux, au sens de `form(model)` : son état, ses règles et sa conversion vers `@tandem/schemas` ; seulement pour un formulaire, une autre logique pure porte le nom de ce qu'elle calcule), `-labels` (textes seuls). Classe = nom du fichier en PascalCase, sélecteur `app-<fichier>`.
- Un composant n'exporte que sa classe (et les types de ses entrées et sorties) : une constante ou une fonction utilisée ailleurs sort dans son propre fichier, testé.
- Une valeur n'a qu'une source : une limite partagée avec l'API vient de `@tandem/schemas/limits` (sans Zod), un libellé d'une valeur fermée d'un seul `-labels`, un type d'échange de `@tandem/schemas`.
- Ce qui sert à plusieurs générations va dans `generations/` ; `shared/` ne contient que ce qui ne dépend d'aucune fonctionnalité.
- Verbes du glossaire, front compris. Gestionnaire du template : impératif pour une action du formateur (`generate()`), participe passé pour répondre à la sortie d'un enfant (`approved($event)`). Sorties au participe passé (`solutionStatusChanged`).
- Un identifiant mis dans une URL passe par `encodeURIComponent`.
