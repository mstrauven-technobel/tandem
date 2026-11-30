---
name: notion-doc
description: Rédige le document explicatif d'une notion technique livrée dans Tandem (RAG, embeddings, MCP, agent…) pour que le dev puisse l'expliquer au jury. Usage : /notion-doc <notion>.
argument-hint: <notion, ex. rag>
disable-model-invocation: true
---

# /notion-doc — expliquer une notion au jury

Notion : $ARGUMENTS

## Avant d'écrire

1. Si `$ARGUMENTS` est vide, demander la notion.
2. **Vérifier que la notion est implémentée** : trouver le code qui la porte. Si elle ne l'est pas (ou à moitié), le dire et s'arrêter : on documente ce qui existe, pas ce qui est prévu.
3. Lire ce code, les ADR liés (`docs/adr/`), la section du recap concernée, et `docs/notions/` (ne pas répéter une autre notion : y renvoyer).

## Écrire `docs/notions/<notion-en-kebab>.md`

En **français**, pour un public qui connaît le développement web mais pas forcément l'IA. Phrases courtes, pas de jargon non expliqué. Gabarit de `.claude/rules/docs.md` :

1. **Pourquoi** — le problème concret que la notion résout dans Tandem (et ce qui se passerait sans elle).
2. **À quoi elle sert dans l'app** — quelle fonctionnalité, à quel moment du flux.
3. **Comment ça marche** — le principe en quelques étapes numérotées.
4. **Bibliothèque choisie et pourquoi** — la lib, sa version, les alternatives écartées et la raison ; lien vers l'ADR s'il existe.
5. **Exemple concret et simple** — données fictives Tandem (ex. un support Dev, un groupe de 12 apprenants), entrée → étapes → sortie. Montrer de vraies valeurs, raccourcies si besoin.
6. **Schéma** — un diagramme Mermaid (`flowchart` ou `sequenceDiagram`), lisible sans le texte.
7. **Dans le code** — liens vers les fichiers clés (`[fichier](../../chemin)`), et 3 à 5 **questions probables du jury** avec une réponse courte.
8. **Limites** — ce que la notion ne fait pas, risques connus, pistes V2/V3.

Règles :
- Tout ce qui est affirmé sur le code doit être vrai **dans le code actuel** : citer, ne pas supposer.
- Pas de copie de documentation externe : reformuler, et mettre un lien.
- Ajouter la notion à `docs/notions/README.md` (le créer s'il n'existe pas : tableau notion → une ligne de résumé).

## Après

Ne pas commiter. Proposer un message : `docs(notions): explain <notion>`. Signaler au dev les passages qu'il devrait relire en priorité (ceux où il aura le plus de mal à répondre au jury).
