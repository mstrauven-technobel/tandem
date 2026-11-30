---
name: increment
description: Implémente un seul incrément petit et relisible de Tandem, le teste, puis s'arrête pour la relecture du dev. Usage : /increment <objectif de l'incrément>.
argument-hint: <objectif>
disable-model-invocation: true
---

# /increment — un incrément, puis relecture

Objectif : $ARGUMENTS

## 1. Cadrer (court)

- Reformuler l'objectif en une phrase et donner le **critère de fin** vérifiable (ex. « le test X passe », « la route renvoie Y »).
- Lister les fichiers à créer ou modifier.
- **Taille** : relisible en 15 minutes environ. Si c'est plus gros, proposer un découpage et ne faire que le premier morceau.
- **S'arrêter et demander** avant de coder si :
  - une décision structurante n'est tranchée par aucun ADR → proposer `/adr` ;
  - une nouvelle dépendance est nécessaire → la nommer, avec sa raison ;
  - l'objectif est ambigu.
- Sinon, continuer sans attendre.

## 2. Implémenter

- Suivre `CLAUDE.md`, les règles de `.claude/rules/` et les skills du domaine (Angular, MCP, Docker, `claude-api`).
- Code, commentaires et noms de tests en anglais ; identifiants selon le glossaire.
- Rester dans le périmètre : pas de refactoring opportuniste, pas de fonctionnalité « tant qu'on y est ». Noter ce qu'on remarque au passage pour plus tard.
- Écrire les tests avec le code (règles du domaine en priorité, faux ports, pas de réseau).

## 3. Vérifier

- Lancer les scripts du workspace concerné : tests, lint, build (ou typecheck).
- Si quelque chose échoue : corriger ou le signaler avec la sortie. Ne jamais affaiblir un test pour le faire passer.

## 4. S'arrêter pour la relecture

Ne pas commencer d'autre incrément. Ne pas commiter. Rendre au dev :

- **Ce qui a été fait** en 2 ou 3 phrases, et si le critère de fin est atteint.
- **Fichiers modifiés** (liens), dans l'ordre conseillé de lecture.
- **Points à relire en priorité** : choix non évidents, et pourquoi ils ont été faits (ce que le dev devra savoir expliquer au jury).
- **Comment tester à la main** si pertinent (commande ou requête).
- **Résultat des vérifications** (tests, lint, build), honnêtement.
- **Relecture indépendante** : proposer l'agent `code-reviewer`, et `security-auditor` si l'incrément touche une route, un prompt, l'agent, le serveur MCP, l'indexation, l'export ou des données de profil.
- **Notion livrée ?** Si l'incrément termine une notion (RAG, MCP, agent…), proposer `/notion-doc`.
- **Message de commit proposé** (Conventional Commits, en anglais).
- **Incrément suivant suggéré**, en une ligne.
