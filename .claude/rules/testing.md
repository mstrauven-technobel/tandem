---
paths:
  - "**/*.spec.ts"
  - "**/*.test.ts"
  - "**/test/**"
---
# Tests

- Le framework de test du back n'est pas encore choisi (Vitest côté Angular, voir `angular.md`) : à trancher au premier incrément du back.
- **Aucun test ne touche le réseau ni ne coûte de l'argent** : le LLM est remplacé par un faux `LlmProvider`, ChromaDB par un faux `VectorStore`.
- Priorité : les règles du domaine (`LessonPlan`, `GroupProfile`, `PrerequisiteGap`) et la validation Zod des sorties du LLM.
- Un test = un comportement, nommé en anglais : `it('rejects a theory block longer than the maximum duration')`.
- Un incrément n'est livré que si ses tests passent. Si un test échoue, le dire avec la sortie, ne pas l'adapter pour qu'il passe.
