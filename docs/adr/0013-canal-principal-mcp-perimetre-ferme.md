# ADR-0013 — Canal principal : l'application, et un serveur MCP en périmètre fermé

- **Statut :** accepté
- **Date :** 2026-12-11

## Contexte

Tandem a deux canaux pour le formateur :

- **l'application** (Angular et API NestJS), qui porte les générations : fiche méthode, plan de cours, support de cours ;
- **son assistant** (Claude Desktop), branché sur le serveur MCP `course-materials` (CA10).

Le découpage demande de fixer, avant le n° 19, ce que le serveur MCP expose. Ce choix décide de ce que reçoivent les formateurs qui préfèrent leur assistant.

Faits relevés le 11/12/2026 dans les documents du projet :

- **Entretiens :** 3 formateurs sur 5 préfèrent une application, 2 leur assistant. L'un d'eux veut « éviter d'avoir un outil en plus ». Un sixième n'a pas répondu.
- **Synthèse des entretiens :** la valeur de Tandem est ce que Claude seul n'a pas : le référentiel de compétences, les fiches méthode, le profil de groupe et la validation du plan.
- **Récapitulatif, règle de répartition :** MCP pour ce qui est partagé avec d'autres clients (supports, référentiel), fonctions internes pour ce qui est propre à l'application (profils, documents importés, validation).
- **Récapitulatif, serveur MCP :** 4 outils (`search_course_materials`, `list_course_materials`, `get_course_material`, `get_competencies`) et 3 ressources (`material://`, `competencies://`, `template://`).
- Ce que Claude Desktop reçoit du serveur part chez Anthropic. Le profil de groupe n'est jamais exposé par MCP.
- Les documents importés (PDF) restent hors MCP ([ADR-0005](0005-ingestion-documents-pdf.md)).
- Au n° 20, l'API elle-même lit les supports par MCP : le serveur sert deux clients, l'application et Claude Desktop.

## Options

| Critère | **A. Hybride actuel** | B. Hybride étendu | B'. A + fiches méthode |
|---|---|---|---|
| Ce que le MCP expose | Les 4 outils et les 3 ressources du récapitulatif : supports et référentiel | A + `search_teaching_methods` + `validate_generation` (règles métier sur un plan fourni par le LLM) | A + `search_teaching_methods` |
| Pour qui préfère l'assistant (2 sur 5) | Des réponses sourcées sur les supports et le référentiel, sans méthodes ni validation | Une bonne part de la valeur de Tandem : méthodes adaptées, plan vérifié | Les méthodes adaptées, sans validation |
| Sécurité et données | Surface minimale, lecture seule, aucune donnée personnelle | Plus d'outils (OWASP LLM06). `validate_generation` reçoit un JSON écrit par le LLM : schéma strict à l'entrée. Plus de contenu envoyé à Anthropic | Aucune donnée personnelle dans les fiches méthode, collection déjà indexée |
| Coût sur le projet | Prévu (n° 19 et 20) | Un incrément de plus au moins ; les règles de validation sortent de l'API vers un paquet partagé | Un outil de plus |
| Explication au jury | Directe : la règle de répartition du récapitulatif | Plus riche, mais « pourquoi l'application ? » devient une vraie question | Il faut justifier pourquoi les méthodes et pas la validation |
| Retour en arrière | L'extension reste possible par une révision de cet ADR | Difficile une fois des clients branchés | Comme A |

## Décision

**L'application est le canal principal ; le serveur MCP `course-materials` expose seulement les supports et le référentiel (4 outils, 3 ressources), en lecture seule, et toute extension passe par une révision de cet ADR.**

## Justification

1. **La majorité des formateurs interrogés préfère l'application** (3 sur 5). Les générations, leur validation par le formateur et leur impression y vivent déjà.
2. **La règle de répartition du récapitulatif reste vraie** : MCP pour ce qui est partagé entre clients, fonctions internes pour ce qui est propre à l'application. Elle se défend en une phrase.
3. **Le serveur MCP n'est pas qu'une démo** : au n° 20, l'API passe elle-même par MCP pour lire les supports. Le même serveur sert donc deux clients, l'application et Claude Desktop. C'est le cas d'usage du protocole.
4. **Surface minimale** (OWASP LLM06) : uniquement de la lecture, aucune donnée personnelle, rien de ce qui touche au formateur ou au groupe.
5. **Le planning** : les n° 19 et 20 sont déjà comptés ; B ajoute au moins un incrément sur un projet de deux semaines.

## Conséquences

**Positives**

- Le périmètre des n° 19 et 20 est fixé et vérifiable.
- Aucun profil, aucune préférence de formateur ni aucun document importé ne peut partir vers Claude Desktop.
- Une seule règle à expliquer au jury pour dire ce qui passe par MCP.

**Négatives et risques**

- **Les formateurs qui préfèrent leur assistant (2 sur 5) n'ont qu'une partie de la valeur de Tandem** : le référentiel, mais ni les fiches méthode ni la validation. Pour eux, Claude Desktop reste une porte d'accès aux supports.
- **Déclencheurs d'une révision :**
  - si de nouveaux entretiens font pencher la préférence vers l'assistant, ajouter d'abord `search_teaching_methods` (option B'), sans donnée personnelle et peu coûteux ;
  - s'il reste du temps après le lot 4b, B' peut être livré en bonus, après révision de cet ADR ;
  - `validate_generation` (option B) ne viendra qu'avec un schéma strict à l'entrée et un paquet de règles partagé entre l'API et le serveur.

## Règles d'implémentation

- Le serveur `course-materials` (`apps/mcp-server`) enregistre **exactement** les outils `search_course_materials`, `list_course_materials`, `get_course_material`, `get_competencies` et les ressources `material://{id}`, `competencies://{training}`, `template://course-material`. Un test liste les outils et les ressources et compare à cette liste.
- Aucun outil d'écriture ; chaque outil est annoté `readOnlyHint: true` et `destructiveHint: false`.
- Le serveur ne lit **jamais** les tables des formateurs, des groupes (profils et niveaux), des générations ni des documents importés, ni la collection ChromaDB `reference_documents`.
- Les paramètres venus du client (`trainingCode`, `module`, `competencyCodes`, `limit`…) sont validés par un schéma Zod de `packages/schemas` avant tout appel au `VectorStore` ou à la base.
- Les extraits renvoyés sont encadrés comme donnée non fiable (`packages/untrusted-content`), avec leur source et leur version.
- Tout outil ou ressource en plus demande une révision de cet ADR, et la mise à jour du test de périmètre.

## Liens

- [ADR-0002 — Version du SDK MCP](0002-version-sdk-mcp.md)
- [ADR-0005 — Ingestion des documents PDF](0005-ingestion-documents-pdf.md) (documents importés hors MCP)
- [Récapitulatif](../recap-copilote-pedagogique.md), sections « Appels d'outils » et « Serveur MCP »
- [Synthèse des entretiens](../entretiens/synthese.md), « Canal principal »
