# ADR-0005 — Ingestion de documents PDF

- **Statut :** accepté
- **Date :** 2026-12-04
- **Révision :** 2026-12-04, retrait logique d'un document, garde-fous appliqués à l'indexation des supports et des fiches, package `packages/untrusted-content`, caractères d'étiquette Unicode ajoutés à la liste fermée (voir [Révision du 2026-12-04](#révision-du-2026-12-04))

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
  - d'abord retirer les morceaux de ChromaDB, puis renseigner `deleted_at`. Si la seconde étape échoue, le document n'est plus cherchable mais reste affiché, et le retrait peut être relancé sans risque ;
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

## Liens

- [ADR-0004 — Canevas et découpage du RAG](0004-canevas-et-decoupage-rag.md) : révision du 2026-12-04 (refuser ou redécouper)
- [ADR-0006 — Parcours d'une génération](0006-parcours-generation.md) : capsule, vérification des sources, rendu
- [ADR-0002 — Version du SDK MCP](0002-version-sdk-mcp.md) : ce qui est exposé par le serveur MCP
- [unpdf](https://github.com/unjs/unpdf), [PDF.js](https://github.com/mozilla/pdf.js), [pdf-parse](https://github.com/mehmet-kozan/pdf-parse)
- [OWASP Top 10 pour les applications LLM 2025](https://genai.owasp.org/llm-top-10/) : LLM01 (injection), LLM05 (sortie mal traitée), LLM10 (consommation)
