---
name: adr
description: Challenge l'analyse du dev sur une décision d'architecture, puis rédige l'ADR une fois d'accord. Usage : /adr <sujet ou analyse du dev>.
argument-hint: <sujet ou analyse>
disable-model-invocation: true
---

# /adr — de l'analyse à l'ADR

Sujet ou analyse du dev : $ARGUMENTS

Deux phases, **séparées par l'accord explicite du dev**. Ne jamais écrire le fichier ADR pendant la phase 1.

## Phase 1 — Challenger

1. Lire `docs/adr/README.md`, les ADR liés, et la section concernée de `docs/recap-copilote-pedagogique.md`.
2. Si `$ARGUMENTS` est vide ou trop vague, demander au dev son analyse (le problème, son option préférée, pourquoi). Ne pas l'inventer à sa place.
3. **Vérifier les faits à la source** (versions, API, licences, support) : doc officielle, npm, dépôt GitHub. Noter la date de vérification.
4. Répondre au dev, en français, de façon concise :
   - **Reformulation** du besoin en une phrase.
   - **Options** : celle du dev + 1 à 3 alternatives crédibles (pas d'homme de paille), en tableau de critères utiles à Tandem (contraintes V1, feuille de route V2/V3, sécurité, coût, temps d'un projet de 2 semaines, explicabilité au jury).
   - **Points faibles de l'analyse du dev**, dits franchement. Si l'analyse est bonne, le dire aussi.
   - **Recommandation** et ce qui ferait changer d'avis.
   - Vérifier la règle « un port = un remplacement prévu » si la décision touche aux ports.
5. **S'arrêter** et attendre la décision du dev. Itérer si besoin.

Si la question n'est pas structurante (réversible en une heure, locale à un fichier), le dire : pas besoin d'ADR.

## Phase 2 — Rédiger (après accord)

1. Numéro : le suivant dans `docs/adr/` (`NNNN`, 4 chiffres). Fichier : `docs/adr/NNNN-titre-court-en-kebab.md`.
2. Contenu en **français**, gabarit de `.claude/rules/docs.md` :
   Statut (accepté), Date (aujourd'hui), Contexte, Options (tableau), Décision (une phrase en gras), Justification (numérotée), Conséquences (positives / négatives et risques), Règles d'implémentation, Liens.
3. Les « Règles d'implémentation » sont concrètes et vérifiables en relecture de code.
4. Mettre à jour la table de `docs/adr/README.md`.
5. Si l'ADR remplace un ADR existant : passer l'ancien au statut « remplacé par ADR-NNNN ».
6. Si le recap ou une règle de `.claude/rules/` contredit la décision : le signaler et proposer la correction (une ligne, avec lien vers l'ADR).
7. Ne pas commiter. Proposer un message : `docs(adr): add ADR-NNNN <title>`.
