# Lancer la démo de Tandem chez soi

Cette page s'adresse au jury : elle permet de lancer Tandem sur son propre ordinateur avec **Docker seul**, sans rien installer d'autre (ni Node, ni base de données). Tout tourne en local : l'application n'est joignable que depuis votre machine. Les choix techniques derrière ce lancement sont expliqués dans l'[ADR-0018](adr/0018-conteneurisation-demo-locale.md).

## Ce qu'il faut

| Prérequis | Détail |
|---|---|
| Docker | [Docker Desktop](https://www.docker.com/products/docker-desktop/) sous Windows (avec WSL 2, proposé à l'installation) ou macOS (Intel et Apple Silicon) ; Docker Engine avec le plugin Compose sous Linux |
| Git | Pour récupérer le dépôt (ou téléchargez-le en ZIP depuis GitHub) |
| Disque | Environ 10 Go libres : images, cache de construction et données de la démo |
| Internet | Au premier lancement (images Docker, paquets npm, modèle d'embeddings), puis à chaque génération (API Anthropic) |
| Une clé de l'API Anthropic | La vôtre, créée sur [console.anthropic.com](https://console.anthropic.com). Chaque génération est payée sur cette clé : **fixez d'abord un plafond de dépense** dans la console |

## Lancer la démo

**1. Récupérer le dépôt.**

```powershell
git clone https://github.com/mstrauven-technobel/tandem.git
cd tandem
```

**2. Préparer le fichier de configuration.** Copiez `.env.demo.example` en `.env.demo`, puis ouvrez `.env.demo` et collez votre clé après `ANTHROPIC_API_KEY=`.

```powershell
Copy-Item .env.demo.example .env.demo
```

Sous macOS ou Linux : `cp .env.demo.example .env.demo`.

Le fichier contient aussi le modèle utilisé (`LLM_MODEL`, Sonnet par défaut) et le port (`DEMO_PORT`, 8080 par défaut). `.env.demo` n'est jamais envoyé sur GitHub : votre clé reste sur votre machine.

**3. Lancer.**

```powershell
docker compose -f compose.demo.yaml --env-file .env.demo up --build
```

Le premier lancement prend **7 à 10 minutes** (7 min 10 s mesurées le 16/12/2026, images de base déjà téléchargées) : Docker construit les images, puis un service d'initialisation prépare tout (modèle d'embeddings, base de données, données fictives, index de recherche). Quand les journaux se calment et que l'API affiche `Nest application successfully started`, ouvrez **[http://localhost:8080](http://localhost:8080)**, avec `localhost` et non `127.0.0.1` : l'API n'accepte que l'adresse exacte du front.

Les lancements suivants prennent environ une minute : rien n'est reconstruit ni retéléchargé ; l'initialisation vérifie chaque étape et réindexe les supports.

## Utiliser Tandem

1. Choisissez un formateur fictif : la connexion est simulée, il n'y a pas de mot de passe.
2. Décrivez un groupe (« Groupes », puis « Nouveau groupe »), ou passez directement à une demande.
3. « Nouvelle demande » : une fiche méthode ou un plan de cours. Chaque génération appelle l'API Anthropic une à quatre fois (une proposition, puis jusqu'à trois corrections si les règles métier ne sont pas respectées).

Toutes les données sont fictives. Les supports de cours de démonstration (développement web, réseaux) sont déjà indexés.

## Suivre, arrêter, supprimer

Toutes les commandes se lancent depuis le dossier `tandem`.

| Pour… | Commande |
|---|---|
| Lancer en arrière-plan (sans garder le terminal) | `docker compose -f compose.demo.yaml --env-file .env.demo up -d --build` |
| Voir les journaux de l'API (dont le coût de chaque appel au LLM) | `docker compose -f compose.demo.yaml logs -f api` |
| Voir ce que l'initialisation a fait | `docker compose -f compose.demo.yaml logs init` |
| Arrêter (les données sont gardées) | `docker compose -f compose.demo.yaml down` |
| Tout supprimer : base, index, modèle, secrets de la démo | `docker compose -f compose.demo.yaml down -v` |
| Supprimer aussi les images construites | `docker image rm tandem-demo-node tandem-demo-web` |

`down -v` n'efface que les données de cette démo, sur votre machine. Le lancement suivant repart de zéro (une dizaine de minutes, sans reconstruire les images).

## En cas de problème

| Symptôme | Cause probable et solution |
|---|---|
| `Bind for 127.0.0.1:8080 failed: port is already allocated` | Un autre programme utilise le port 8080 : mettez par exemple `DEMO_PORT=8090` dans `.env.demo`, relancez, puis ouvrez `http://localhost:8090` |
| `couldn't find env file: …\.env.demo` | L'étape 2 n'est pas faite, ou la commande n'est pas lancée depuis le dossier `tandem` |
| L'API et le serveur MCP ne démarrent pas | L'initialisation a échoué (souvent : pas d'Internet au premier lancement). Lisez `docker compose -f compose.demo.yaml logs init`, puis relancez : elle reprend là où elle s'est arrêtée |
| Le front s'affiche, mais le choix du formateur échoue | La page est ouverte par `http://127.0.0.1:8080` : ouvrez `http://localhost:8080` (l'API refuse toute autre adresse, par sécurité) |
| L'API s'arrête aussitôt avec une erreur de configuration | `ANTHROPIC_API_KEY` est vide ou `LLM_MODEL` n'est pas l'un des trois modèles proposés dans `.env.demo` |
| Une génération échoue | Clé invalide ou plafond de dépense atteint : voir `docker compose -f compose.demo.yaml logs api` |
| Sous Windows, Docker ne démarre pas | WSL 2 doit être activé : Docker Desktop le propose à l'installation |

## Ce que la démo ne couvre pas

- **Claude Desktop** : le serveur MCP de Tandem tourne dans la démo, mais seule l'application s'en sert. Le brancher à Claude Desktop demande l'installation de développement (voir le [README](../README.md#démarrer) et le [serveur MCP](../apps/mcp-server/README.md)).
- **Les scripts d'évaluation** (RAG, cas hostiles) : ce sont des outils de développement, lancés hors de Docker.
