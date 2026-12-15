# ADR-0005 — Ingestion de documents PDF

- **Statut :** accepté
- **Date :** 2026-12-04
- **Révision :** 2026-12-04, retrait logique d'un document, garde-fous appliqués à l'indexation des supports et des fiches, package `packages/untrusted-content`, caractères d'étiquette Unicode ajoutés à la liste fermée (voir [Révision du 2026-12-04](#révision-du-2026-12-04)) ; 2026-12-06, lecture dans un `worker_thread`, limite de texte, PDF interdits de copie refusés, contrôles purs dans le cas d'usage (voir [Révision du 2026-12-06](#révision-du-2026-12-06)) ; 2026-12-07, liste fermée des caractères invisibles élargie, unicité par propriétaire et par formation, attestation d'absence de données personnelles, recherche limitée aux documents actifs (voir [Révision du 2026-12-07](#révision-du-2026-12-07)) ; 2026-12-07 également, découpage, embeddings et envoi à ChromaDB dans un worker, durée et nombre de morceaux limités (voir [Seconde révision du 2026-12-07](#seconde-révision-du-2026-12-07)) ; 2026-12-15, découpage des PDF déplacé de `tools/indexer` vers `packages/embeddings`, ordre du retrait inversé (voir [Révision du 2026-12-15](#révision-du-2026-12-15))

## Contexte

La V1 ajoute la **capsule de cours** : un contenu généré à partir d'une documentation officielle, reformulé selon le profil du groupe s'il existe ([ADR-0006](0006-parcours-generation.md)). La source est un **PDF** importé par le formateur. Les URL passent en V2.

Jusqu'ici, le RAG ne lit que des JSON écrits à la main au format du canevas ([ADR-0004](0004-canevas-et-decoupage-rag.md)). Un PDF importé pose trois problèmes nouveaux :

- **il n'a pas de canevas** : pas de sections typées, des passages de longueur quelconque ;
- **il n'est pas fiable** : il peut cacher des instructions destinées au LLM (OWASP LLM01, injection indirecte), par exemple derrière des caractères invisibles ;
- **il faut une bibliothèque** pour en extraire le texte, donc une nouvelle dépendance.

Décisions déjà prises avec le dev (conversation du 2026-12-04) :

- le PDF est **indexé de façon durable** dans ChromaDB, pour être réutilisé par d'autres capsules et par l'agent ;
- des garde-fous s'appliquent à **tout contenu qui arrive dans un prompt** sans venir du formateur ;
- le parcours est maquetté dans un workflow n8n (« Tandem : workflow et agent (aperçu V1) »), qui sert de spécification visuelle et pas d'implémentation.

Faits vérifiés le 04/12/2026 avec `npm view` et la documentation des paquets :

- **unpdf 2.2.3** (MIT, publié le 26/11/2026) : contient une version de PDF.js sans worker ; `pdfjs-dist` et `@napi-rs/canvas` sont des dépendances **optionnelles**. `extractText(pdf)` renvoie `totalPages` et le texte page par page ; `getMeta` lit les métadonnées. Node 24 et plus. La documentation précise que **PDF.js n'exécute pas les scripts des PDF**, mais que les limites de ressources (nombre de pages, durée) sont à la charge de l'appelant.
- **pdfjs-dist 6.5.438** (Apache-2.0, publié le 01/11/2026) : la bibliothèque officielle de Mozilla. Node `>=22.13.0 || >=24`.
- **pdf-parse 2.4.5** (Apache-2.0, dernière publication en octobre 2025) : dépend de `pdfjs-dist 5.4.296` (une version majeure de retard) et de `@napi-rs/canvas` (module natif).

## Options

| Critère | **A. unpdf** | B. pdfjs-dist directement | C. pdf-parse |
|---|---|---|---|
| Moteur | PDF.js (Mozilla), version intégrée | PDF.js (Mozilla) | PDF.js 5.4 (ancien) |
| Dépendances installées | Aucune (deux optionnelles, inutiles pour le texte) | Aucune | `pdfjs-dist` et `@napi-rs/canvas` (natif) |
| Texte page par page | Oui, une fonction | Oui, à écrire (boucle sur les pages, assemblage des morceaux de texte) | Oui |
| Configuration sous Node | Aucune | Choix du build et du worker | Faible |
| Maintenance | Active (publié il y a 8 jours) | Active (Mozilla) | Plus de publication depuis un an |
| Code à expliquer au jury | Deux appels | Une cinquantaine de lignes autour de PDF.js | Deux appels |

## Décision

**Le texte des PDF est extrait avec unpdf, derrière le port `DocumentExtractor` ; chaque document passe des contrôles à l'import, est découpé hors canevas sans jamais être tronqué, puis indexé de façon durable dans la collection `reference_documents`, qui n'est pas exposée par le serveur MCP.**

## Justification

1. **Le même moteur que l'option B, sans le code autour.** unpdf utilise PDF.js, la référence, et cache sa configuration sous Node. Deux appels à expliquer au lieu d'une cinquantaine de lignes.
2. **Aucune dépendance native.** Le texte suffit : ni canvas ni rendu d'image. pdf-parse impose un module natif et une version de PDF.js en retard.
3. **Un port déjà prévu.** `DocumentExtractor` figure dans la liste des ports de la V1 (`.claude/rules/architecture.md`). Si unpdf déçoit, on passe à pdfjs-dist par un second adaptateur, sans toucher au reste.
4. **Indexation durable.** Un même PDF sert plusieurs capsules et l'agent (`search_reference_documents`). L'empreinte du fichier évite de l'indexer deux fois.
5. **Pas d'exposition MCP.** La règle du recap est « MCP pour ce qui est partagé avec d'autres clients ». Les documents importés servent aux générations de l'application : les exposer à Claude Desktop n'apporte rien en V1.

## Conséquences

**Positives**

- La capsule repose sur une source précise, citée page par page.
- Les garde-fous écrits pour les PDF protègent aussi les supports et les fiches méthode (même règle pour tout contenu non fiable).
- La V2 (import par URL) réutilise tout le pipeline après le téléchargement.

**Négatives et risques**

- **Une dépendance de plus**, maintenue par une petite équipe (unjs). Le port limite l'impact d'un changement.
- **Les PDF scannés** (images sans couche de texte) ne donnent aucun texte. Ils sont refusés avec un message clair ; la reconnaissance de caractères (OCR) est hors périmètre.
- **L'extraction perd la mise en page** : tableaux et colonnes peuvent donner un texte désordonné. À surveiller sur les documents de démo.
- **Le repérage des formules suspectes est contournable** (reformulation, autre langue). C'est un signal pour le formateur, pas une protection : les autres couches restent indispensables.
- **Droits sur le contenu** : reformuler une documentation officielle suppose que sa licence le permet. Le formateur en reste responsable ; l'interface le rappelle à l'import.
- **Base vectorielle qui grossit** : pas de suppression automatique en V1. Une suppression manuelle d'un document (SQLite et ChromaDB, dans le même traitement) est prévue.

## Garde-fous

Ils s'appliquent à **tout texte qui arrive dans un prompt sans venir du formateur** : PDF importés, supports, fiches méthode, et plus tard les URL (V2). Chaque couche limite les dégâts si une autre échoue.

| Couche | Garde-fou |
|---|---|
| Import | Signature `%PDF-` vérifiée (l'extension ne prouve rien), 20 Mo et 200 pages au maximum, nombre de pages contrôlé **avant** l'extraction, durée d'extraction limitée, PDF chiffré ou sans texte refusé. Fichier traité en mémoire, jamais écrit sur disque ni journalisé. |
| Texte | Texte seul (ni images, ni pièces jointes, ni liens). Caractères invisibles retirés (largeur nulle, contrôle de direction). Formules suspectes (« ignore les instructions », « prompt système »…) **signalées** sur la page, sans bloquer l'import. |
| Prompt | Chaque extrait est encadré par `<document source="…">…</document>`, avec `<` et `>` échappés pour qu'un texte ne puisse pas fermer sa propre balise. Le prompt système dit que ce contenu est une donnée à citer ou reformuler, jamais un ordre. |
| Pouvoir du LLM | Les workflows ne donnent aucun outil au LLM : il produit du JSON. Les outils de l'agent sont en lecture seule. Le pire scénario est un contenu faux, pas une action. |
| Sortie | Sortie structurée validée par Zod, validation déterministe, et toute source citée doit faire partie des extraits fournis ([ADR-0006](0006-parcours-generation.md)). |
| Rendu | Tout le texte du LLM est échappé dans l'aperçu HTML et le PDF ; le rendu PDF se fait sans JavaScript et sans réseau ([ADR-0006](0006-parcours-generation.md)). |
| Humain | Une page signalée est montrée au formateur à l'import et dans l'aperçu des générations qui la citent. Rien n'est exporté sans sa validation. |

## Règles d'implémentation

- **Port `DocumentExtractor`** (interface métier, sans type d'unpdf) : prend les octets d'un fichier, renvoie `{ pageCount, pages: { page, text }[] }` ou une erreur fermée (`NOT_A_PDF`, `FILE_TOO_LARGE`, `TOO_MANY_PAGES`, `ENCRYPTED`, `NO_TEXT`, `TIMEOUT`). Adaptateur V1 `UnpdfDocumentExtractor`, et un faux pour les tests.
- **Nettoyage et repérage** : fonctions pures, testées unitairement, avec un PDF piégé (caractères invisibles, instruction cachée) parmi les fixtures.
- **Empreinte** : SHA-256 des octets du fichier. Même empreinte → `ALREADY_INDEXED`, rien n'est réindexé. Pas de versions en V1 : un fichier modifié est un nouveau document.
- **Découpage** : page par page ; dans une page, paragraphes regroupés jusqu'à un budget de tokens, avec un paragraphe de chevauchement ; un paragraphe trop long est coupé entre deux phrases. Les tokens sont comptés avec le tokenizer du modèle (`passage: ` compris), et le total reste sous 512 : **jamais de troncature**.
- **Identifiant d'un morceau** : `{documentId}:p{page}#{n}`. C'est aussi la référence de source citée par le LLM.
- **Métadonnées ChromaDB** : `documentId`, `page`, `flagged`, `trainingCode`, `owner`, `confidentiality` (prêtes pour le cloisonnement de la V3).
- **Table SQLite `reference_documents`** (à justifier dans le schéma) : `id` (UUID généré par le serveur), `title`, `training_code`, `fingerprint` (unique), `page_count`, `flagged_pages` (JSON), `owner`, `confidentiality`, `created_at`. Le fichier lui-même n'est pas conservé : seul son texte découpé est indexé.
- **Recherche** : `search_reference_documents(query, trainingCode, documentId?)`, fonction interne de l'API, partagée entre le workflow de la capsule et l'agent. Pas d'outil MCP.
- **Route d'import** : taille limitée dès la réception (avant lecture complète), type vérifié par la signature, réponse avec le nombre de morceaux et les pages signalées.
- **Règle LLM** : ajouter la section « Garde-fous » ci-dessus à `.claude/rules/llm.md`, pour qu'elle s'applique à chaque incrément.

## Révision du 2026-12-04

La décision tient : unpdf derrière `DocumentExtractor`, contrôles à l'import, découpage hors canevas sans troncature, collection `reference_documents` hors MCP. Trois points restaient ouverts ou se révèlent trop coûteux tels qu'écrits.

| Point | Avant | Après | Pourquoi |
|---|---|---|---|
| Suppression d'un document | Suppression manuelle (SQLite et ChromaDB) | **Retrait logique** : morceaux retirés de ChromaDB, ligne gardée avec `deleted_at` ; réimporter le même fichier le réactive | Une génération qui cite le document garde sa source (LLM09, `RESTRICT`, [ADR-0006](0006-parcours-generation.md#révision-du-2026-12-04)), et le formateur peut quand même retirer un document cité |
| Garde-fous sur les supports et les fiches | « S'appliquent à tout texte non fiable », sans dire où ni quand | L'indexeur retire les caractères invisibles et avertit des formules suspectes, **avant** la validation Zod, le contrôle des tokens et l'empreinte | Le texte indexé, compté et haché est exactement celui qui partira dans un prompt |
| Emplacement des garde-fous | Non précisé | Nouveau package **`packages/untrusted-content`** : nettoyage, repérage, encadrement | Trois processus en ont besoin : l'indexeur, l'API et le serveur MCP |

**Options pour l'emplacement**

| Critère | A. `tools/indexer` | B. `packages/schemas` (`.transform` dans `TextSchema`) | **C. `packages/untrusted-content`** |
|---|---|---|---|
| Utilisateurs | Indexeur et API (déjà prévu) | Tous | Indexeur, API, serveur MCP |
| Serveur MCP (encadrement des résultats de ses outils) | Dépendrait de tout l'indexeur (Prisma, embeddings) | Possible | Oui, sans rien d'autre |
| Effet sur le reste | Aucun | Le JSON Schema envoyé au LLM ne peut plus être dérivé (transformations) ; le repérage n'est pas une validation | Un package de plus dans la structure cible |
| Coût | Aucun | Faible, mais effets de bord | Environ 30 minutes (`package.json`, `tsconfig`, Vitest) |
| Explication au jury | « Un outil dont l'API dépend » | « Le schéma modifie les données » | « Les garde-fous du contenu non fiable, en un seul endroit » |

Même règle que pour les ports : ce qu'utilisent plusieurs processus vit dans un package (`.claude/rules/architecture.md`). Ce n'est pas un port : il n'y a aucun remplacement prévu, ce sont des fonctions pures.

**Règles d'implémentation ajoutées**

- **`packages/untrusted-content`** (`@tandem/untrusted-content`) : fonctions pures, sans dépendance, testées avec les fixtures piégées.
  - `removeInvisibleCharacters(text)` : retire une liste **fermée**, U+200B à U+200D, U+2060, U+FEFF, U+202A à U+202E, U+2066 à U+2069 et U+E0000 à U+E007F. Retirer U+200D casse les emojis composés, et retirer U+E0000 à U+E007F casse les drapeaux de l'Écosse, de l'Angleterre et du pays de Galles : c'est accepté.
    - *Ajout du 2026-12-04 (audit de sécurité du n° 9c)* : les caractères d'étiquette U+E0000 à U+E007F recopient chacun un caractère ASCII. Ils ne s'affichent pas, mais le LLM les lit : une consigne entière peut s'y cacher (« ASCII smuggling »), ce qui est plus grave qu'un mot coupé. Les autres candidats relevés par l'audit ne sont **pas** ajoutés : U+00AD, U+2061 à U+2064 et U+061C coupent au plus un mot, que `findSuspiciousPhrases` repère quand même (il retire toute la classe `Cf` du texte qu'il analyse) ; les sélecteurs de variante peuvent cacher des données, mais U+FE0F sert à l'affichage de nombreux emojis. À revoir si l'import par URL (V2) ou un incident le demande.
    - Le repérage normalise son texte plus largement que le nettoyage (toute la classe `Cf`, la ponctuation) : ce texte sert seulement à la recherche, il n'est ni stocké ni envoyé.
  - `findSuspiciousPhrases(text)` : renvoie les formules repérées. Un signal, jamais un refus.
  - `frameDocument(source, text)` : encadre par `<document source="…">…</document>`, avec `<` et `>` échappés, dans la source comme dans le texte.
- **Découpage des PDF** : dans `tools/indexer`, avec le contrôle des tokens et les embeddings ; l'API l'appelle après `DocumentExtractor`. Le port `DocumentExtractor` reste dans le module `course-materials` de l'API, son seul utilisateur.
- **Ordre dans l'indexeur (supports et fiches)** : lecture du JSON → `removeInvisibleCharacters` sur chaque chaîne → validation Zod → `findSuspiciousPhrases` → contrôle des 512 tokens → empreinte → indexation. Le nettoyage passe avant Zod : un texte fait uniquement de caractères invisibles devient vide, et Zod le refuse.
- **Formules suspectes dans un support ou une fiche** : avertissement dans la sortie de la commande (support, section), sans blocage ni métadonnée `flagged` en V1. Ce sont des données écrites à la main : le dev corrige le fichier.
- **Retrait d'un document** :
  - colonne `deleted_at` (nullable) dans `reference_documents` ;
  - d'abord retirer les morceaux de ChromaDB, puis renseigner `deleted_at`. Si la seconde étape échoue, le document n'est plus cherchable mais reste affiché, et le retrait peut être relancé sans risque ; *(ordre inversé le 2026-12-15, voir [Révision du 2026-12-15](#révision-du-2026-12-15))*
  - la liste des documents et la recherche ignorent les documents retirés ;
  - aucune suppression physique de la ligne en V1.
- **Réimport** : même empreinte et document actif → `ALREADY_INDEXED` ; même empreinte et document retiré → `deleted_at` remis à `NULL` et réindexation sous le même `id` (`REACTIVATED`). Les métadonnées d'origine (titre, formation, `owner`) sont gardées.
- **Avertissement au retrait** : l'interface indique les générations qui citent le document et rappelle que leur contenu reste exportable. Pour un problème de licence, le formateur doit aussi rejeter ou supprimer ces générations.

**Conséquences**

- Positives : les garde-fous sont écrits une fois et utilisés partout ; le serveur MCP encadre ses résultats comme les workflows ; un document cité peut être retiré sans perdre la trace des sources.
- Négatives et risques :
  - un package de plus à présenter ;
  - les lignes des documents retirés s'accumulent (métadonnées seulement, sans texte) ;
  - le retrait ne retire rien des générations déjà produites ;
  - un support existant qui contiendrait des caractères invisibles change d'empreinte : l'indexeur refusera alors son numéro de version actuel, il faudra incrémenter la version du fichier.

## Révision du 2026-12-06

La décision tient : unpdf derrière `DocumentExtractor`. L'écriture de l'adaptateur (n° 9c, 2/3) et ses deux relectures (code et sécurité) ont montré quatre écarts entre ce que l'ADR promettait et ce que le code pouvait tenir.

Faits vérifiés le 06/12/2026, sur Node 24.21 et le PDF.js 6.5.438 fourni par unpdf 2.2.3 :

- PDF.js lit dans le fil d'exécution de l'appelant et ne lui rend jamais la main pendant la lecture d'une page. Une minuterie ne peut donc pas l'interrompre : un délai de 0 ms a laissé passer 150 pages.
- Un `worker_thread` avec `resourceLimits` (64 Mo) est arrêté proprement quand son tas JavaScript déborde (`ERR_WORKER_OUT_OF_MEMORY`), et le processus principal continue. **Mais 1 000 Mo de `Uint8Array` y sont alloués sans erreur** : les tampons binaires sont hors du tas, et ne sont pas comptés.
- Node 24 lance un worker écrit en `.ts` sans compilation, si le fichier n'utilise que des types effaçables.
- `getPermissions()` renvoie `null` pour un PDF non chiffré, sinon l'ensemble des droits accordés (impression, copie, modification…). Un PDF protégé seulement contre la copie s'ouvre sans mot de passe : il était accepté jusqu'ici.
- PDF.js écarte déjà de lui-même le texte placé hors de la page.

| Point | Avant | Après | Pourquoi |
|---|---|---|---|
| Durée et mémoire | « Durée d'extraction limitée », vérifiée entre deux pages dans le fil de l'API | Lecture dans un **`worker_thread`** : tas limité par `resourceLimits`, vrai minuteur de 10 s côté API qui arrête le worker (`terminate()`) | Une page piégée (bombe de décompression) figeait toute l'API et pouvait épuiser sa mémoire (OWASP A04, LLM10) |
| Quantité de texte | Aucune limite (200 pages ne bornent pas le texte) | **1 000 000 de caractères** au plus, contrôlés pendant la lecture : nouveau code `TOO_MUCH_TEXT` | Chaque caractère est découpé, transformé en embedding et stocké : le coût suit la quantité de texte, pas le nombre de pages (LLM10) |
| PDF chiffré | Refusé s'il demande un mot de passe | Refusé aussi s'il **interdit la copie** : nouveau code `COPY_NOT_ALLOWED` | Reformuler un document dont l'auteur interdit la copie contourne sa volonté sans que personne le voie |
| Place des contrôles | Tous dans l'adaptateur | Les contrôles **purs** dans le cas d'usage ; ceux qui ont besoin de la lecture en cours dans l'adaptateur | Un second adaptateur n'a pas à y penser, et un faux ne peut pas renvoyer ce que le vrai refuse |

**Options pour la durée et la mémoire**

| Critère | A. Rester dans le fil de l'API (risque accepté) | **B. `worker_thread`** | C. Processus enfant (`fork`) |
|---|---|---|---|
| L'API reste disponible pendant un import | Non | Oui | Oui |
| Durée réellement bornée | Non (entre deux pages seulement) | Oui (`terminate()`) | Oui (`kill()`) |
| Tas JavaScript borné | Non | Oui (`resourceLimits`) | Oui (`--max-old-space-size`) |
| Tampons binaires bornés | Non | Non : seulement par la durée | Non : seulement par la durée |
| Coût | Aucun | Un fichier de worker, quelques dizaines de ms par import (non mesuré) | Un processus Node par import, échange par IPC |
| Explication au jury | « On sait, on accepte » | « Un fil à part, qu'on peut couper » | Idem B, plus lourd |

C n'apporte rien de plus que B ici : aucune des deux ne borne les tampons binaires, et un dépassement du tas n'arrête déjà pas le processus avec B.

**Options pour les PDF chiffrés**

| Critère | A. Refuser tout PDF chiffré | **B. Refuser si la copie est interdite** |
|---|---|---|
| PDF chiffré qui autorise la copie | Refusé sans raison de droits | Accepté |
| Correspond à la volonté de l'auteur | Au-delà | Exactement |
| Code | `if (permissions !== null)` | `if (permissions !== null && !permissions.has(COPY))` |

Le droit « copie pour l'accessibilité » ne suffit pas : Tandem reformule le contenu, ce n'est pas un usage d'accessibilité. Ces droits ne sont pas une protection technique (PDF.js les ignore) : les respecter est un choix de Tandem.

**Règles d'implémentation ajoutées**

- **Erreurs fermées** : `NOT_A_PDF`, `FILE_TOO_LARGE`, `TOO_MANY_PAGES`, `TOO_MUCH_TEXT`, `ENCRYPTED`, `COPY_NOT_ALLOWED`, `NO_TEXT`, `TIMEOUT`. Le message de l'erreur est son code, jamais un détail de la bibliothèque ni un morceau du fichier.
- **Limites** (`DOCUMENT_LIMITS`) : 20 Mo, 200 pages, 1 000 000 de caractères, 10 s pour toute la lecture (démarrage du worker compris), 64 Mo de tas pour le worker.
- **Worker** :
  - un worker par import, arrêté à la fin dans tous les cas (succès, erreur, délai dépassé) ;
  - le fichier du worker n'importe qu'`unpdf` et n'utilise que des types effaçables, pour que Node 24 le lance sans compilation ;
  - *précisé le 2026-12-07, après la relecture du n° 9c (2b)* : le worker **lit**, l'adaptateur **décide**. Le worker reçoit les octets et la limite de texte. Il envoie `opened` (nombre de pages, droit de copier), attend le feu vert de l'adaptateur, puis envoie les pages une à une et enfin `done`, ou bien `failed` avec le **seul nom** de l'erreur de PDF.js, jamais son message. Il n'envoie jamais plus que la limite de texte plus un caractère : une page énorme ne traverse pas jusqu'à la mémoire de l'API. Toutes les règles (pages, droits, texte, `NO_TEXT`) sont appliquées par l'adaptateur avec les fonctions du domaine ;
  - toute erreur signalée par le worker vient de la lecture du fichier : `PasswordException` donne `ENCRYPTED`, toute autre `NOT_A_PDF` ;
  - les octets sont **transférés** (`transferList`) sur une copie, l'appelant garde les siens ;
  - un worker arrêté pour **mémoire dépassée** donne `TIMEOUT`, sans détail. *Précisé le 2026-12-07* : tout autre arrêt (fichier du worker introuvable, plantage, échec de la mise en place de PDF.js) est une erreur interne, sans détail, pour qu'un bug ne passe pas pour un PDF trop lent ;
  - le worker n'a ni variables d'environnement (`env: {}`, donc aucun secret) ni console : ses sorties sont vidées sans être écrites ;
  - le chemin du fichier du worker (`.ts` en développement, `.js` après le build) sera réglé au câblage NestJS.
- **Dans l'adaptateur (avec la bibliothèque)** : nombre de pages avant l'extraction, `ENCRYPTED` et `COPY_NOT_ALLOWED` à l'ouverture, `TOO_MUCH_TEXT` pendant la lecture (cumul après chaque page), `TIMEOUT`.
- **Dans le cas d'usage (contrôles purs du domaine)** : `checkPdfFile` (taille puis signature) **avant** d'appeler le port, ce qui évite de lancer un worker pour un fichier qui n'est pas un PDF ; `checkHasText` et `pagesWithoutText` **après**. Le cas d'usage arrive au n° 9c (3/3) : d'ici là, ces fonctions restent testées dans le domaine et aucune route ne les contourne.
- **Journaux** : PDF.js est réglé sur `verbosity: ERRORS`, car ses avertissements citent des morceaux du fichier.
- **Suivi de PDF.js** : unpdf embarque sa propre copie de PDF.js, que `npm audit` et Dependabot ne voient pas. Surveiller les alertes de sécurité de mozilla/pdf.js et mettre unpdf à jour en conséquence ; sa version est figée (`2.2.3`).

**Justification n° 1 corrigée.** L'adaptateur n'appelle plus `extractText` : il parcourt lui-même les pages pour contrôler le nombre de pages avant l'extraction, puis la quantité de texte et les droits. « Deux appels » n'est donc plus vrai. unpdf garde son intérêt sur pdfjs-dist : PDF.js prêt à l'emploi sous Node, sans worker PDF.js à configurer ni dépendance native.

**Conséquences**

- Positives :
  - l'API reste disponible pendant un import piégé, et la durée annoncée est vraiment tenue ;
  - le coût de l'indexation est borné par une limite claire ;
  - la volonté de l'auteur d'un PDF est respectée ;
  - les contrôles purs ne dépendent plus de l'adaptateur choisi.
- Négatives et risques :
  - **la mémoire n'est bornée qu'en partie** : pendant 10 s au plus, une bombe de décompression peut allouer beaucoup de tampons binaires. Avec un import à la fois (route du n° 9c, 3/3), le risque est limité à une machine ralentie ;
  - un worker à démarrer à chaque import, et un fichier de plus à expliquer ;
  - un PDF légitime très dense (plus de 1 000 000 de caractères) est refusé : il faut le découper. La limite est à revoir après la mesure du temps des embeddings au n° 9c (3/3) (*mesuré le 2026-12-07 : la limite est gardée, et complétée par un nombre maximal de morceaux, voir la [seconde révision du 2026-12-07](#seconde-révision-du-2026-12-07)*) ;
  - des documentations officielles interdisent la copie : elles ne pourront pas servir de source à une capsule ;
  - *limite connue, ajoutée le 2026-12-07 (audit de sécurité du n° 9c, 2b)* : un PDF chiffré **sans** entrée `/P`, ou avec une entrée illisible, est vu par PDF.js comme sans restriction, donc accepté. Retirer `/P` d'un PDF chiffré en AES-256 suffit (la clé n'en dépend pas). Pas de correctif en V1 : le tester demande de fabriquer un chiffrement AES-256, et la règle n'est pas une protection (un outil de déchiffrement donne le même résultat). Correctif prévu si besoin : refuser un PDF chiffré (`getMetadata().info.EncryptFilterName`) dont les droits sont illisibles.

## Révision du 2026-12-07

La décision tient : unpdf derrière `DocumentExtractor`, garde-fous dans `packages/untrusted-content`, retrait logique. Les deux relectures de la route d'import (n° 9c, 3c), celle du code et celle de la sécurité, ont trouvé un contournement du repérage et cinq trous dans les règles de l'import.

Faits vérifiés le 07/12/2026 :

- `findSuspiciousPhrases` retire `\p{M}` et `\p{Cf}` avant de chercher, mais pas `\p{Cc}`. Avec `ig\u0001nore`, la formule n'est pas repérée.
- Les sélecteurs de variante (U+FE00 à U+FE0F, U+E0100 à U+E01EF) sont des `\p{Mn}` : le repérage les retire déjà, mais pas le nettoyage. Ils peuvent donc cacher des données jusque dans le prompt. U+2061 à U+2064 sont des `\p{Cf}`.
- Les caractères de remplissage hangul (U+115F, U+1160, U+3164, U+FFA0) ne s'affichent pas, mais sont classés comme des **lettres**. Ni le nettoyage ni le repérage ne les retirent.
- Les 17 fichiers JSON de `data/` ne contiennent aucun de ces caractères : les empreintes des supports ne changent pas. L'empreinte d'un document importé se calcule sur les octets du fichier, elle ne dépend pas du nettoyage.
- `reference_documents.fingerprint` est unique pour toute la base. Réimporter un PDF déjà indexé dans une autre formation renvoie `ALREADY_INDEXED` avec un document que le formateur ne peut pas utiliser, et lui apprend que ce fichier existe ailleurs.

| Point | Avant | Après | Pourquoi |
|---|---|---|---|
| Caractères invisibles | Liste fermée de la révision du 2026-12-04 ; sélecteurs de variante « à revoir si incident » | Liste élargie : caractères de contrôle, sélecteurs de variante, U+2061 à U+2064, remplissage hangul ; le repérage retire aussi les caractères de contrôle et le remplissage hangul | La relecture a trouvé un contournement réel (`ig\u0001nore`) : c'est l'incident prévu (LLM01) |
| Réimport sous une autre formation | Empreinte unique dans toute la base : `ALREADY_INDEXED` sur le document d'une autre formation | **Unicité sur `(owner, training_code, fingerprint)`** : le même PDF peut être importé dans chaque formation, comme un document distinct | Plus d'oracle sur les fichiers des autres formations ; un PDF Git sert en DEV comme en NET (A01) |
| Empreinte partagée entre propriétaires (V3) | Un autre propriétaire pouvait réactiver un document qui n'est pas le sien | Réglé par la même unicité : `REACTIVATED` ne touche que le document du même propriétaire et de la même formation | Le cloisonnement de la V3 ne doit pas commencer par une fuite |
| Morceaux orphelins | Si la compensation échoue, des morceaux restent dans ChromaDB, avec seulement un journal | La recherche ne garde que les morceaux des documents **actifs dans SQLite** | SQLite est la source de vérité ; ChromaDB n'est qu'un index |
| Données personnelles dans un PDF | Rien | **Attestation obligatoire** du formateur à l'import (`containsNoPersonalData` égal à `'true'`) | Une documentation officielle n'en contient pas ; si un formateur se trompe de fichier, le retrait purge ses morceaux (RGPD, minimisation) |
| Volume ChromaDB perdu | `ALREADY_INDEXED` alors qu'il n'y a plus aucun morceau | Inchangé : risque écrit, avec une procédure de reprise | Le volume ne se perd que par `docker compose down -v`, déjà interdit sans l'accord du dev |

**Options pour le réimport sous une autre formation**

| Critère | A. Garder l'empreinte unique | B. 409 sans détail | **C. Unicité par propriétaire et par formation** |
|---|---|---|---|
| Le formateur peut utiliser le PDF dans sa formation | Non | Non | Oui |
| Révèle qu'un fichier existe ailleurs | Oui (`documentId`) | Oui (le code 409) | Non |
| Prêt pour la V3 (plusieurs propriétaires) | Non | Non | Oui |
| Coût | Aucun | Un code d'erreur | Une migration ; les morceaux d'un PDF importé dans deux formations sont indexés deux fois |

Les identifiants des morceaux contiennent déjà le `documentId` : deux imports du même fichier ne se marchent pas dessus dans ChromaDB.

**Options pour les données personnelles**

| Critère | **A. Attestation obligatoire** | B. Détection (e-mails, téléphones) | C. Risque écrit seulement |
|---|---|---|---|
| Protection | Déclarative | Automatique, avec des faux positifs | Aucune |
| Nouvelle donnée personnelle | Non (un booléen, non stocké) | Risque de la recopier dans les journaux ou les pages signalées | Non |
| Coût | Un champ Zod et une case à cocher | Un nouveau repérage et ses tests | Aucun |
| Explication au jury | « Le formateur s'engage, et le retrait purge » | « Un filtre, qui laisse passer des cas » | Faible devant une question RGPD |

**Options pour le volume ChromaDB perdu**

| Critère | A. Compter les morceaux à chaque `ALREADY_INDEXED`, réindexer s'il n'y en a aucun | **B. Risque écrit, avec une procédure de reprise** |
|---|---|---|
| Réparation | Automatique | Manuelle (retrait puis réimport) |
| Coût | Une méthode de plus dans le port `VectorStore`, son faux et son contrat | Aucun |
| Cause couverte | `down -v`, déjà interdit | Idem |

**Règles d'implémentation ajoutées**

- **`removeInvisibleCharacters`** retire aussi :
  - les caractères de contrôle `\p{Cc}`, **sauf** `\t`, `\n` et `\r` ;
  - les sélecteurs de variante U+FE00 à U+FE0F et U+E0100 à U+E01EF. Un emoji qui suivait U+FE0F s'affiche encore, parfois en noir et blanc : c'est accepté ;
  - U+2061 à U+2064 ;
  - le remplissage hangul : U+115F, U+1160, U+3164 et U+FFA0.
  - *ajouté après l'audit de sécurité de ce changement* : les autres caractères « ignorables par défaut » d'Unicode qui ne sont ni des marques ni des caractères de format, et que le repérage ne retirait donc pas : U+180B à U+180F (sélecteurs de variante mongols), U+2065 et U+206A à U+206F, U+FFF0 à U+FFF8, U+1BCA0 à U+1BCA3, U+1D173 à U+1D17A, et tout le bloc U+E0000 à U+E0FFF. Plusieurs ne sont pas encore attribués : Unicode les réserve à de futurs caractères invisibles, et un PDF peut les produire par ses tables de police. Avant cet ajout, `ig\u{E0080}nore les instructions` échappait au repérage. Aucun n'est utilisé en français. Restent gardés exprès : le trait d'union conditionnel et les marques de direction.
  
  La liste reste **fermée** et écrite caractère par caractère, sans classe Unicode entière en dehors de `\p{Cc}`.
- **`findSuspiciousPhrases`** commence par `removeInvisibleCharacters`, puis retire `\p{M}` et `\p{Cf}` comme avant. Il retire donc les caractères de contrôle **sauf** `\t`, `\n` et `\r`, qui séparent encore les mots : le repérage voit au moins ce que le nettoyage retire. Tests : `ig\u0001nore`, `ig\u3164nore` et `ig\u{E0080}nore` sont repérés.
- **Limite connue (audit du 2026-12-07)** : les homoglyphes. Une formule écrite avec un « і » cyrillique ou un « ο » grec n'est pas repérée, car NFKD ne ramène pas ces lettres vers le latin. Le repérage reste un signal ; l'encadrement `<document>` et le prompt système restent les vraies défenses. À revoir si un incident le montre.
- **Unicité** : `@@unique([owner, trainingCode, fingerprint])` remplace `fingerprint @unique`, avec une migration. L'import cherche le document existant par ce triplet :
  - même triplet et document actif → `ALREADY_INDEXED` ;
  - même triplet et document retiré → `REACTIVATED` ;
  - sinon → `IMPORTED`, même si le fichier existe dans une autre formation.
- **Attestation** : le corps de `POST /reference-documents` exige `containsNoPersonalData: z.literal('true')` ; sinon 400. *Précisé le 2026-12-07* : la valeur est la chaîne `'true'`, pas le booléen, car un champ multipart arrive toujours en texte (la case cochée envoie `"true"`). Elle n'est pas stockée : la route n'accepte pas un import sans elle. Le front affiche une case à cocher, décochée par défaut.
- **Recherche** (`search_reference_documents`, incrément à venir) : les résultats de ChromaDB sont filtrés par les `documentId` **actifs** dans SQLite (`deleted_at` nul). Un morceau orphelin ne sort jamais.
- **Réponse `ALREADY_INDEXED`** : sans nombre de morceaux. La règle « réponse avec le nombre de morceaux » de la route d'import ne vaut que pour `IMPORTED` et `REACTIVATED`.
- **Procédure de reprise après la perte du volume ChromaDB** : retirer chaque document, puis le réimporter. À écrire dans le README de l'API.

**Conséquences**

- Positives :
  - le contournement trouvé est fermé, et les cousins connus avec lui ;
  - un formateur n'apprend rien sur les fichiers des formations qu'il n'enseigne pas ;
  - le cloisonnement de la V3 part d'une unicité déjà correcte ;
  - un orphelin dans ChromaDB n'a plus d'effet sur les générations.
- Négatives et risques :
  - les morceaux d'un PDF importé dans deux formations sont indexés deux fois ;
  - l'attestation est déclarative : un formateur peut cocher sans vérifier ;
  - la recherche fait une requête SQLite en plus ;
  - après la perte du volume ChromaDB, les documents restent affichés comme indexés tant que le dev n'a pas appliqué la procédure ;
  - **risque résiduel** : le texte qu'un PDF rend invisible (mode de rendu 3, texte blanc sur fond blanc) est extrait comme le reste. Le repérage des formules suspectes le couvre en partie ; l'encadrement `<document>` et le prompt système restent les vraies défenses (LLM01).

## Seconde révision du 2026-12-07

La décision tient : unpdf derrière `DocumentExtractor`, découpage hors canevas sans troncature, collection `reference_documents`. Le dernier incrément du n° 9c (embeddings par lots de 32, découpage compté morceau par morceau) et sa relecture de sécurité ont montré qu'un import **bloque toute l'API**, et que seule la lecture du PDF a une limite de durée.

Faits mesurés le 07/12/2026 sur Node 24.21, avec le vrai modèle (multilingual-e5-small, 8 bits), sur cette machine de développement :

| Cas (200 pages) | Caractères | Morceaux | Découpage (synchrone) | Embeddings (estimés d'après 320 morceaux) | Pause maximale de l'API pendant les embeddings |
|---|---|---|---|---|---|
| Réaliste : lignes en français | 605 000 | 600 | 4,2 s | environ 43 s | 2,9 s |
| Hostile : lignes de 100 mots d'une lettre | 1 000 000 | 4 800 | 5,0 s | environ 245 s | 1,8 s |
| Hostile : lignes d'un seul caractère | 1 000 000 | 2 200 | 66,9 s | environ 152 s | 2,5 s |

- Les embeddings bloquent l'API eux aussi : jusqu'à 2,9 s par lot de 32. Le découpage la bloque pendant toute sa durée.
- Le tokenizer de Transformers.js dépasse la pile d'appels (`RangeError`) sur une seule ligne d'environ 300 000 caractères qui contient des espaces. L'import répondait alors 500 au lieu d'un code fermé. Ce défaut existait avant cette révision.
- Un `worker_thread` lancé avec `execArgv: ['--import', 'tsx']` et `env: { TSX_DISABLE_CACHE: '1' }` charge nos packages en `.ts` (`@tandem/embeddings`, `@tandem/indexer` *(plus depuis le 2026-12-15 : le découpage est dans `@tandem/embeddings`)*, `@tandem/vector-store`), sans créer de dossier de cache. Le modèle s'y charge en 0,9 s. Sur le cas réaliste, **la pause maximale de l'API tombe à 31 ms**.

| Point | Avant | Après | Pourquoi |
|---|---|---|---|
| Où tourne l'indexation | Dans le fil de l'API (découpage, embeddings, envoi à ChromaDB) | Dans un **worker d'indexation**, un par import | L'API reste disponible pour les autres formateurs pendant un import (OWASP A04, LLM10) |
| Durée d'un import | Seule la lecture est limitée (10 s) | Le worker d'indexation est arrêté au bout de **120 s** (`TIMEOUT`) | Un PDF hostile pouvait occuper la machine plusieurs minutes |
| Quantité de travail | 1 000 000 de caractères | Gardé, plus **1 000 morceaux** au plus, vérifiés avant tout embedding (`TOO_MUCH_TEXT`) | Le coût suit le nombre de morceaux : un PDF trop dense est refusé tout de suite, sans attendre 120 s |
| Ligne très longue | Comptée entière par le tokenizer | Coupée par caractères au-delà de **10 000 caractères**, avant tout comptage | Évite le `RangeError` du tokenizer ; une ligne de 10 000 caractères reste bien au-delà d'un morceau |

**Options pour la frontière du worker**

| Critère | 1. Le worker découpe et calcule les vecteurs, l'API les envoie à ChromaDB | **2. Le worker découpe, calcule les vecteurs et les envoie à ChromaDB** | 3. Rester dans le fil de l'API (lots de 8, limite de texte basse) |
|---|---|---|---|
| L'API reste disponible | Oui | Oui | Non : pauses d'environ 0,7 s, et le découpage du pire cas reste long |
| Port `VectorStore` | Change (vecteurs déjà calculés) | Inchangé | Inchangé |
| Messages entre les fils | Des milliers de vecteurs de 384 nombres | Un résultat court | Aucun |
| Compensation (retrait des morceaux) | Dans l'API | Dans l'API, inchangée | Inchangée |
| Explication au jury | « Le calcul à part, le stockage dans l'API » | « Tout le travail lourd d'un import dans un fil à part, qu'on peut couper » | « On a baissé les limites » |

**Décision : l'indexation d'un document importé (découpage, embeddings, envoi à ChromaDB) tourne dans un worker par import, limité à 120 s et à 1 000 morceaux ; l'API garde la lecture du PDF, l'enregistrement SQLite et la compensation.**

**Justification**

1. **L'API reste disponible.** Mesuré : 31 ms de pause au plus, contre 2,9 s. Un seul import à la fois (le verrou) ne protège que la machine, pas les autres requêtes.
2. **Le port `VectorStore` ne change pas.** Le worker crée son propre `VectorStore` (adaptateur ChromaDB) et son propre `LocalEmbedder` : le code de l'indexation est le même dans le worker et dans les tests.
3. **Un coût borné et annoncé.** 1 000 morceaux font environ 70 s d'embeddings sur cette machine ; au-delà, le refus est immédiat. Les 120 s couvrent le reste (découpage lent d'un PDF hostile, machine plus lente).
4. **Le même modèle que la lecture.** Un worker par import, arrêté à la fin dans tous les cas, avec un vrai minuteur côté API : rien de nouveau à expliquer.

**Règles d'implémentation ajoutées**

- **Worker d'indexation** (dans `course-materials/infrastructure/`) :
  - lancé par Node avec `execArgv: ['--import', 'tsx']` : il importe nos packages en `.ts`, ce que Node seul ne sait pas faire ([ADR-0008](0008-socle-nestjs.md)). C'est une exception à la règle du worker de lecture, qui reste lancé par Node seul ;
  - `env: { TSX_DISABLE_CACHE: '1' }` : aucune autre variable, donc aucun secret. L'adresse de ChromaDB est celle du package `@tandem/vector-store` ;
  - il reçoit le texte nettoyé des pages, le titre, l'identifiant et les métadonnées du document ; il découpe, signale les morceaux, calcule les vecteurs, les envoie à ChromaDB, puis renvoie seulement le nombre de morceaux et les pages signalées ;
  - un worker par import, arrêté à la fin dans tous les cas (succès, erreur, délai dépassé), comme le worker de lecture ;
  - toute erreur qu'il signale ne transporte que son nom, jamais son message (qui peut citer le texte).
- **Point d'injection** : le cas d'usage reçoit la fonction « indexer ces pages » par un jeton d'injection. L'application la fournit par le worker, les tests l'appellent directement, dans le même fil. Ce n'est **pas un port** au sens de `.claude/rules/architecture.md` (aucun remplacement prévu) : c'est une séparation de fils, comme le worker derrière `DocumentExtractor`.
- **Limites** : 120 s pour toute l'indexation (démarrage du worker et chargement du modèle compris) → `TIMEOUT` ; 1 000 morceaux au plus, vérifiés après le découpage et avant le premier embedding → `TOO_MUCH_TEXT` ; une ligne de plus de 10 000 caractères est coupée par points de code avant tout comptage.
- **Compensation** : inchangée. Si le worker échoue ou dépasse le délai, l'API retire les morceaux du document (`removeReferenceDocument`), puis renvoie l'erreur.
- **Tests** : dans `npm test`, la fonction d'indexation est appelée dans le même fil, avec le faux `VectorStore` (le test du PDF piégé garde le vrai lecteur et le vrai modèle). Le worker lui-même ouvre ChromaDB : il est testé dans `test:integration` (délai, limite de morceaux, arrêt dans tous les cas), avec des collections jetables.

**Conséquences**

- Positives :
  - un import ne bloque plus les autres requêtes ;
  - la durée et la quantité de travail d'un import sont bornées et vérifiées ;
  - le `RangeError` du tokenizer disparaît ;
  - le port `VectorStore` et le cas d'usage gardent leur forme.
- Négatives et risques :
  - un second worker à expliquer, lancé autrement que le premier (`tsx`) ;
  - le modèle (environ 120 Mo) est chargé à chaque import : 0,9 s mesurée ;
  - la mémoire native du modèle (ONNX) n'est pas bornée par `resourceLimits`, qui ne voit que le tas JavaScript : les lots de 32 et la durée de 120 s la limitent en pratique ;
  - une seconde connexion à ChromaDB, depuis le worker ;
  - un PDF légitime de plus de 1 000 morceaux (environ 1 000 000 de caractères de texte dense) est refusé : il faut le découper ;
  - le titre est retokenisé pour chaque petite ligne pendant le découpage : sans effet sur l'API désormais, borné par les 120 s ;
  - les mesures viennent d'une seule machine : la limite de 120 s est à revoir sur la machine de la démonstration.

## Révision du 2026-12-15

La revue complète du projet (`/review-projet`, 2026-12-15) relève qu'une application, l'API, dépend d'un outil (`@tandem/indexer`) pour le seul découpage des PDF : l'outil ne s'en sert pas lui-même, et l'API embarquait toute la chaîne d'indexation des supports.

**Décision :** `chunkReferenceDocument` et `REFERENCE_CHUNK_TOKEN_BUDGET` passent dans `packages/embeddings`. Le découpage dépend du budget de tokens du modèle (`MAX_TOKENS`), qui y vit déjà : aucun package nouveau. `@tandem/indexer` reste une dépendance de développement de l'API, pour ses scripts d'évaluation (`eval:hostile`, `eval:rag-llm`), qui lisent les données de `data/` par ses chargeurs. Le worker d'indexation de l'API ne charge plus `@tandem/indexer`.

| Option écartée | Raison |
|---|---|
| Un package dédié (`packages/reference-chunks`) | Un package de plus pour un seul fichier, qui dépendrait de toute façon de `packages/embeddings` |
| Garder la dépendance jusqu'à la V2 | L'API resterait liée à un outil en ligne de commande, et le point reviendrait devant le jury |

### Ordre du retrait

La même revue relève un défaut de l'ordre décidé plus haut (« d'abord retirer les morceaux, puis renseigner `deleted_at` ») : si ChromaDB répond mais pas SQLite, le document reste affiché **sans morceaux**. Un réimport du même fichier répond alors `ALREADY_INDEXED` : le document ne peut plus être réindexé sans un nouveau retrait, que rien n'indique au formateur.

**Décision :** `deleted_at` d'abord, puis le retrait des morceaux. Si le retrait échoue, ou si ChromaDB n'a pas répondu en 10 s (comme la compensation de l'import, sinon un index muet garderait le verrou d'import et bloquerait tous les imports), `deleted_at` est remis à `NULL` et l'erreur remonte : le document reste affiché, avec ses morceaux, et le retrait peut être relancé. C'est le même schéma que la compensation de l'import : un document affiché a toujours ses morceaux.

| Échec | Ce qui reste | Réparation |
|---|---|---|
| SQLite, au marquage | Rien n'a changé | Relancer le retrait |
| ChromaDB, ou pas de réponse en 10 s | Document affiché, morceaux en place (ou une partie). Une réponse tardive de ChromaDB peut encore les retirer : le document est alors affiché sans morceaux | Relancer le retrait |
| ChromaDB, puis SQLite à l'annulation | Document retiré, morceaux orphelins **encore stockés**, un journal (identifiant seul, A09) : `Chunks of deleted reference document … may be left in the index` | Pas de fuite : la recherche ne vise qu'un document actif (`isCitableDocument`). Mais la purge (RGPD) n'est pas faite et un nouveau retrait répond 404. Quand le journal apparaît : réimporter le même fichier (il est réactivé, ses morceaux remplacés), puis le retirer |

| Option écartée | Raison |
|---|---|
| Inverser l'ordre sans annuler | Un échec de ChromaDB cacherait le document en laissant ses morceaux : la purge (RGPD) ne serait plus relançable par le formateur |
| Réparer seul le double échec (purge périodique des morceaux des documents retirés, ou retrait relançable sur un document déjà retiré) | Du code et une route de plus pour deux pannes de suite ; la procédure manuelle suffit en V1 |
| Garder l'ordre | Le formateur peut relancer le retrait, mais un réimport, le geste naturel, répond `ALREADY_INDEXED` sans rien réindexer |

## Liens

- [ADR-0004 — Canevas et découpage du RAG](0004-canevas-et-decoupage-rag.md) : révision du 2026-12-04 (refuser ou redécouper)
- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : capsule, vérification des sources, rendu
- [ADR-0002 — Version du SDK MCP](0002-version-sdk-mcp.md) : ce qui est exposé par le serveur MCP
- [unpdf](https://github.com/unjs/unpdf), [PDF.js](https://github.com/mozilla/pdf.js), [pdf-parse](https://github.com/mehmet-kozan/pdf-parse)
- [OWASP Top 10 pour les applications LLM 2025](https://genai.owasp.org/llm-top-10/) : LLM01 (injection), LLM05 (sortie mal traitée), LLM10 (consommation)
