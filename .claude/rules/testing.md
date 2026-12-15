---
paths:
  - "**/*.spec.ts"
  - "**/*.test.ts"
  - "**/test/**"
---
# Tests

- **Vitest partout** (front, API, serveur MCP, packages, outils) : un seul framework dans le monorepo. Importer `describe`, `it`, `expect` depuis `vitest` (pas de globales). Fichiers `*.test.ts` à côté du code testé ; dans le front, `*.spec.ts`, la convention d'Angular (ADR-0017).
- **Aucun test ne touche le réseau ni ne coûte de l'argent** : le LLM est remplacé par un faux `LlmProvider`, ChromaDB par un faux `VectorStore`.
- **Seule exception : les tests d'intégration** (`*.integration.test.ts`), contre un service local de `compose.yaml` (jamais Internet). Ils sont exclus de `npm test` et lancés par `npm run test:integration` ; ils échouent clairement si le service est arrêté, sans se sauter. Un faux et son adaptateur passent le même contrat de tests (`*.contract.ts`).
- Priorité : les règles du domaine (`LessonPlan`, `GroupProfile`, `PrerequisiteGap`) et la validation Zod des sorties du LLM.
- Un test = un comportement, nommé en anglais : `it('rejects a theory block longer than the maximum duration')`.
- Un incrément n'est livré que si ses tests passent. Si un test échoue, le dire avec la sortie, ne pas l'adapter pour qu'il passe.
