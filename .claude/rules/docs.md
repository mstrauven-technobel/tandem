---
paths:
  - "docs/**"
---
# Documentation

Ces règles valent pour les ADR, les notions et les documents du jury, rédigés en **français**. Les README et la documentation du code sont en anglais.

Style : français simple, phrases courtes, tableaux pour les comparaisons, schémas en Mermaid (rendus par GitHub). Public : le jury et le dev, qui doit pouvoir tout réexpliquer.

## ADR (`docs/adr/NNNN-titre.md`)

- Écrit **après** challenge et accord du dev, jamais avant.
- Sections : Statut, Date, Contexte, Options (tableau), Décision, Justification, Conséquences (positives / négatives et risques), Règles d'implémentation, Liens.
- Mettre à jour l'index `docs/adr/README.md`.
- Vérifier les faits (versions, API) à la source le jour même, et l'indiquer.

## Document de notion (`docs/notions/<notion>.md`)

Un par notion livrée (RAG, embeddings, MCP, agent, sorties structurées, évaluateur-optimiseur…). Sections :

1. **Pourquoi** : le problème qu'elle résout dans Tandem.
2. **À quoi elle sert dans l'app** : où, pour quelle fonctionnalité.
3. **Comment ça marche** : le principe, sans jargon inutile.
4. **Bibliothèque choisie et pourquoi** : alternatives écartées, lien vers l'ADR s'il existe.
5. **Exemple concret et simple** : données Tandem fictives, entrée → sortie.
6. **Schéma** : Mermaid.
7. **Dans le code** : fichiers concernés (liens), points à savoir expliquer au jury.
8. **Limites** : ce qu'elle ne fait pas, risques connus.
