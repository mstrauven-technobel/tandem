# Tandem — Copilote pédagogique pour formateurs

> Projet personnel — Formation « Développer avec l'IA »
> Statut : analyse terminée, découpage établi ([découpage de la V1](decoupage-v1.md)) ; périmètre de la V1 revu le 2026-12-09 ([ADR-0010](adr/0010-generation-support-de-cours.md), révisions des ADR-0003, 0004 et 0006)
> Nom provisoire : voir [Nom du projet](#nom-du-projet)

---

# Idée métier (besoin métier du projet)

## Contexte

Technobel propose des formations dans le digital (développement, réseaux, IA, business analysis, sécurité…) à des publics aux parcours très variés : reconversions, jeunes diplômés, autodidactes.

Le recrutement suit un parcours établi : publication de l'offre, inscription, premier appel, entretien (obligatoire) et éventuellement test de compétences, puis démarrage de la formation à une date donnée. L'outil de test n'appartient pas à Technobel, qui peut au mieux en obtenir le résultat.

Les formateurs sont des experts de leur matière, mais ils ne sont pas forcément pédagogues de formation. Beaucoup sont **externes** : ils combinent la formation avec une autre activité (consultant chez un client, par exemple), et leurs supports de cours appartiennent souvent à **leur société**, pas à Technobel.

## Problème

- Un même contenu doit être transmis à des groupes dont le bagage et le niveau diffèrent fortement.
- Les formateurs manquent de temps et d'outils pour adapter leur méthode et structurer leurs séances selon le public.
- Le public est majoritairement passif : moins de 10 % des apprenants participent spontanément.
- Les supports de cours sont confidentiels : ils ne doivent pas être soumis à une IA grand public sans cadre. Certains formateurs utilisent déjà une IA sous licence entreprise (2 formateurs externes interrogés sur 2) ; sans outil encadré pour tous, le risque d'un usage non maîtrisé (« shadow AI ») existe.

## Public concerné

| Public | Rôle |
|---|---|
| **Formateurs** (internes et externes) | Utilisateurs principaux : ils préparent leurs séances avec l'outil |
| **Responsables pédagogiques** | Gestion des supports et, à terme, des paramètres par défaut |
| **Apprenants** | Bénéficiaires indirects : ils reçoivent des cours mieux adaptés |
| **Technobel** | Commanditaire : qualité, cohérence, confidentialité |
| **Sociétés des formateurs externes** | Propriétaires de leurs supports ; clientes potentielles du produit (version ultérieure) |
| **Autres profils Technobel** (coachs, responsables de groupe) | Utilisateurs des suggestions d'activités de groupe : teambuilding, ateliers de soft skills (V2) |

## Situation actuelle

- Chaque formateur prépare ses séances seul, selon sa propre expérience.
- La qualité pédagogique varie d'un formateur à l'autre.
- Le test d'entrée n'est pas systématique et son outil est externe. Quand il existe, son résultat sert à la sélection, pas à la préparation pédagogique.
- Les CV des candidats contiennent des informations sur leur bagage, mais ne sont pas exploités pédagogiquement.
- Les supports sont dispersés entre Technobel et les sociétés des formateurs externes.
- Le savoir-faire (ce qui fonctionne avec quel public) n'est pas capitalisé.
- Aucun outil d'IA validé n'existe pour travailler sur les supports internes.

## Valeur attendue

- **Gain de temps** sur la préparation des séances.
- **Montée en compétence pédagogique** des formateurs, par la pratique.
- **Qualité plus homogène** entre formateurs et entre sessions.
- **Engagement accru** des apprenants grâce aux méthodes actives.
- **Confidentialité maîtrisée** : une alternative encadrée aux IA grand public.

---

# Existant et positionnement

> Premier tour d'horizon (recherche web d'octobre 2026), pas une étude de marché exhaustive.

## Solutions existantes

| Catégorie | Exemples | Ce qu'elles font | Limite par rapport au besoin |
|---|---|---|---|
| Générateurs de plans de cours | [Taskade](https://www.taskade.com/generate/lesson-plan/corporate-training-lesson-plan), [Hellotars](https://hellotars.com/ai-apps/ai-lesson-plan-generator), outils pour enseignants (MagicSchool, Eduaide, Brisk) | Plan, objectifs, activités et quiz à partir d'un sujet et d'un niveau | Pensés surtout pour l'école ; ne tiennent pas compte du profil réel du groupe ; pas de garantie sur la confidentialité des supports |
| Création de cours à partir de documents | [Exode](https://corp.exode.biz/en/changelog/ai-course-generation), [WalkMe](https://support.walkme.com/knowledge-base/create-a-course-with-ai/), [Coassemble](https://coassemble.com/resources/new-builder/how-do-i-build-a-course-using-the-ai-agent) | Génèrent un cours en ligne à partir de PDF, DOCX, PPTX | Produisent du e-learning pour l'apprenant, pas une préparation de séance en présentiel pour le formateur |
| Assistants institutionnels | [MonAssistant IA (académie de Bordeaux)](https://ent2d.ac-bordeaux.fr/disciplines/sti-college/2026/09/24/monassistant-ia/) | Aide à la préparation de supports, l'enseignant reste responsable | Limité au collège (technologie) |
| Outils grand public | Gemini, ChatGPT…, recommandés par exemple par [Bruxelles Formation](https://www.bruxellesformation.brussels/wp-content/uploads/2024/06/LIA-dans-la-formation.pdf) | Polyvalents | Aucun cadre pour les supports confidentiels (risque de « shadow AI ») |
| Formations « construire son assistant » | [Elephorm](https://www.elephorm.com/formation/apprendre-former-avec-lia), [Hub France IA](https://hub-franceia.fr/wp-content/uploads/2024/11/LIA-pour-les-formateurs.pdf) | Apprennent aux formateurs à créer leur propre assistant | Confirment le besoin, mais ne fournissent pas d'outil prêt à l'emploi |

Un [guide sur l'apprentissage numérique (OTAN)](https://otan.us/Resources/DigitalLearningGuidance/Chapter/8) souligne que de nombreux générateurs reprennent les habitudes de l'école (cours magistral, déroulé rigide), mal adaptées aux adultes.

## Positionnement

Éléments différenciants (non trouvés dans les solutions repérées) :

1. **Le profil de groupe comme point de départ** : secteur, durée d'expérience, hard skills, soft skills, participation habituelle.
2. **L'adaptation au formateur** : son aisance avec chaque méthode et ses préférences sont prises en compte.
3. **La confidentialité des supports, encadrée par contrat** : fournisseur LLM sous contrat (hébergement UE, pas d'entraînement sur les données), routage selon la confidentialité et cloisonnement entre organisations.
4. **Des plans de cours validés de façon déterministe** (durées, alternance, blocs de théorie).
5. **Un public précis** : adultes en reconversion vers le digital, formateurs experts mais non pédagogues, souvent externes.
6. **Des supports réutilisables par plusieurs clients** via MCP (application, Claude Desktop).

> **En une phrase :** les générateurs existent, mais ils sont pensés pour l'école ou le e-learning. Ce projet est pensé pour un formateur expert, face à un groupe d'adultes hétérogène, avec des supports confidentiels traités dans un cadre maîtrisé.

## Nom du projet

- **Proposition :** Tandem — Copilote pédagogique pour formateurs. Le formateur et l'IA avancent ensemble, et le formateur garde le guidon.
- **Risque :** le nom est déjà très utilisé, notamment par [Tandem Teach](https://classroomsecrets.co.uk/blogs/write-better-school-reports-with-ai) (outil IA pour enseignants, Royaume-Uni) et par [Tandem](https://thepienews.com/news/tandem-language-app-moves-to-second-phase/) (application d'échange linguistique).
- **Décision :** acceptable pour le projet de formation ; à remplacer ou composer si le projet continue ensuite (pistes non vérifiées : Boussole, Passeur).

---

# Présentation vulgarisée

## Le problème

Un formateur peut être excellent dans sa matière sans savoir comment l'enseigner à un groupe d'ex-comptables, puis à un groupe de jeunes diplômés. Préparer une séance adaptée prend du temps, et les outils d'IA publics ne peuvent pas être utilisés avec les supports internes.

## La solution

Un **assistant pédagogique** qui connaît les supports de cours et des méthodes pédagogiques reconnues. Le formateur décrit sa séance et son groupe. L'assistant propose :
- une **méthode adaptée** (jeu de rôle, quiz, travail en binôme…) pour une notion précise, avec la matière adaptée à cette méthode et, s'il le demande, des **exercices par niveau** avec un bonus pour les plus avancés : le document se suffit à lui-même ;
- un **plan de cours** complet, qui respecte les contraintes de temps ;
- un **nouveau support de cours** sur une notion (par exemple les signals Angular), réparti sur un ou plusieurs jours, tiré d'une documentation officielle (PDF importé) et adapté au groupe, avec des exercices dans chaque chapitre ;
- une **réponse à une question libre** (« mon groupe a décroché hier, que faire demain ? »).

Le profil du groupe est optionnel : sans lui, la proposition reste standard.

Il tient compte à la fois du **groupe** et du **formateur** (ses préférences, son aisance avec chaque méthode).

## Usage

1. Le formateur se connecte (simulé en V1) : ses préférences et ses formations sont chargées.
2. Il choisit le type de génération, la formation, la notion à enseigner et, s'il le souhaite, son groupe.
3. Il précise s'il le souhaite ses contraintes (durée, nombre de jours, activités souhaitées) ; pour un support de cours, il choisit un document de référence déjà importé (PDF).
4. L'assistant propose une méthode, un plan ou le sommaire d'un support de cours, avec les sources utilisées. Pour un support, le formateur valide le sommaire, lance la rédaction des chapitres (en file d'attente, il peut s'absenter) puis relit chaque chapitre.
5. Le formateur relit l'aperçu, le corrige si besoin, puis le **valide** (sans impression en V1 ; export en bonus, ou vers Drive, OneDrive ou PPTX en V2).

Il peut aussi poser une question libre sur sa situation, à laquelle l'assistant répond en s'appuyant sur les supports et les fiches méthode.

## Bénéfice

> « Aider chaque formateur à enseigner comme un pédagogue, à partir de ce que ses apprenants savent déjà, avec des supports traités dans un cadre maîtrisé. »

## Livrable (ce qui sera disponible à la fin du projet)

- Une **application web** (Angular + API NestJS) permettant de :
  - sélectionner un formateur (connexion simulée) et gérer ses préférences ;
  - décrire un profil de groupe (persona, saisie à cocher ; import du questionnaire apprenant en V2) ;
  - obtenir une fiche méthode autonome (méthode, matière et, en option, exercices par niveau) ;
  - générer un plan de cours paramétrable et validé ;
  - générer un nouveau support de cours à partir d'un PDF importé : sommaire par jours, puis chapitres rédigés en file d'attente et relus ;
  - prévisualiser chaque génération, puis la valider ;
  - consulter les supports au format du canevas (chargés par l'indexeur ; import depuis l'écran en V2), importer des documents de référence (PDF) ;
  - poser une question libre (mode agent, selon le temps disponible).
- Un **serveur MCP** exposant les supports de cours, utilisable par l'application et par Claude Desktop.
- Un **jeu de données fictif** : supports Développement et Réseaux, référentiel de compétences, profils de groupe, profils formateurs, fiches méthode.
- Le **canevas** (schéma des supports, profils et fiches méthode).
- Un **jeu d'évaluation du RAG** (questions et passages attendus).
- La **feuille de route** vers les données réelles (V2, V3).

---

# Présentation technique

## Principe de fonctionnement

**Solution hybride : un workflow là où le chemin est connu, un agent là où il ne l'est pas.**

1. **Indexation** : les supports de cours et les fiches méthode, au format du canevas, sont découpés en morceaux, transformés en vecteurs (embeddings calculés localement) et indexés dans **ChromaDB** avec leurs métadonnées (formation, module, compétences, version). Les **PDF importés** passent des contrôles, sont découpés hors canevas et indexés dans une collection à part ([ADR-0005](adr/0005-ingestion-documents-pdf.md)).
2. **Routage** : selon le type de demande du formateur, le code oriente vers le bon traitement :
   - **fiche méthode**, **plan de cours** ou **support de cours** → **workflow** ;
   - **question libre** → **agent**.
3. **Workflow** (le code décide des étapes, le LLM intervient à des étapes précises), le même pour toutes les générations ([ADR-0006](adr/0006-parcours-generation.md)) :
   - lecture du profil du formateur et, s'il est choisi, du profil de groupe ; détection des écarts de prérequis (**code**) ;
   - recherche des passages pertinents des supports (**RAG**, via le serveur **MCP**), des méthodes adaptées et, pour un support de cours, du PDF importé (**RAG**) ; tout extrait est encadré comme une donnée non fiable ;
   - génération de la proposition en **sortie structurée** JSON (**LLM**) ;
   - boucle **évaluateur-optimiseur** : une **fonction de validation déterministe** vérifie les règles du type (durées, alternance, méthode exclue, niveaux d'exercice…) et les sources citées. En cas d'erreur, le LLM reçoit les règles violées et corrige, au maximum 3 fois ;
   - pas de juge LLM en V1 : il ne reviendra que si le contenu reste mauvais malgré les prompts ([ADR-0006, révision](adr/0006-parcours-generation.md#révision-du-2026-12-09)) ;
   - pour un support de cours, ce parcours sert deux fois : une fois pour le sommaire, puis une fois par chapitre, traité en file d'attente dans l'API ([ADR-0010](adr/0010-generation-support-de-cours.md)).
4. **Agent** (le LLM décide) : pour une question libre, le LLM choisit lui-même les outils à appeler (**function calling**), dans l'ordre qu'il juge utile, jusqu'à pouvoir répondre. Le nombre d'étapes est limité.
5. **Résultat** : affiché (aperçu HTML échappé), **validé par le formateur** (export en bonus, ou vers Drive, OneDrive ou PPTX en V2). Il conserve les références et versions des sources utilisées.

### Pourquoi un hybride

| Critère | Workflow | Agent |
|---|---|---|
| Prévisibilité | Toujours les mêmes étapes | Le LLM peut oublier une étape ou en ajouter |
| Appels au LLM | 1 génération + corrections éventuelles | 1 appel par décision (souvent 5 à 10) |
| Coût de l'API (au token) et temps de réponse | Économe, rapide | Plus coûteux, plus lent |
| Tests et débogage | Chaque étape se teste séparément | Comportement plus difficile à tester |
| Flexibilité | Ne gère que les cas prévus | Gère des demandes inattendues |

La préparation d'une méthode ou d'un plan suit toujours le même chemin : un workflow est plus fiable, plus économe et plus facile à tester. Une question libre ne se prête pas à un chemin fixé d'avance : l'agent y apporte une vraie valeur. C'est la démarche recommandée par Anthropic dans *Building effective agents* : la solution la plus simple d'abord, l'agent pour les problèmes ouverts.

**Les étapes du workflow et les outils de l'agent sont les mêmes fonctions**, appelées soit par le code (workflow), soit par le LLM (agent). Elles sont écrites une seule fois.

## Composants

| Composant | Rôle |
|---|---|
| Front Angular | Interface du formateur : profil, profil de groupe, demandes, aperçu, validation, impression, liste des supports et import des PDF |
| API NestJS | Routage des demandes, workflows, file d'attente des chapitres, agent, validation des générations, import des PDF, gestion des données structurées |
| Workflows (SDK Anthropic) | Un parcours commun pour la fiche méthode, le plan de cours et le support de cours : génération, boucle évaluateur-optimiseur |
| Agent (SDK Anthropic, tool runner) | Boucle LLM + appels d'outils pour les questions libres ; le fournisseur reste remplaçable via le port `LlmProvider` |
| Serveur MCP `course-materials` | Accès aux supports et au référentiel, partagé entre l'app et Claude Desktop |
| ChromaDB | Base vectorielle : collections `course_materials`, `teaching_methods` et `reference_documents` (PDF importés) |
| Base relationnelle (SQLite) | Référentiel, formateurs, groupes, paramètres, générations, versions des supports, documents importés |
| Générateur de données | Script de génération des données fictives selon le canevas |

## Appels d'outils

Fonctions partagées entre le workflow (appelées par le code) et l'agent (appelées par le LLM via le **function calling**) :

| Outil | Paramètres | Retour | Source | Workflow | Agent |
|---|---|---|---|---|---|
| `get_trainer_profile` | `trainerId` | Préférences de plan, aisance par méthode, méthodes exclues | SQLite | ✓ | ✓ |
| `get_group_profile` | `groupId` | Bagage dominant, minorités, dispersion par compétence, participation | SQLite | ✓ | ✓ |
| `get_competencies` | `trainingCode`, `codes?` | Compétences et leurs prérequis | MCP | ✓ | ✓ |
| `detect_prerequisite_gaps` | `groupId` (le profil sert de périmètre, [ADR-0011](adr/0011-detection-ecarts-prerequis.md)) | Prérequis non acquis, nombre d'apprenants concernés et nombre de niveaux inconnus | SQLite | ✓ | ✓ |
| `search_course_materials` | `query`, `trainingCode`, `module?`, `competencyCodes?`, `limit?` | Passages pertinents + référence et version du support | MCP → ChromaDB | ✓ | ✓ |
| `search_teaching_methods` | `goal`, `audience`, `constraints` | Fiches méthode pertinentes + source | ChromaDB | ✓ | ✓ |
| `search_reference_documents` | `query`, `trainingCode`, `documentId?` | Passages des PDF importés + référence de page, pages signalées | ChromaDB | ✓ (support de cours) | ✓ |
| `get_default_settings` | — | Valeurs par défaut du plan (durée max. de théorie, pauses…) | SQLite | ✓ | — |
| `validate_generation` | `generation`, `settings`, `allowedSources` | Liste des règles violées selon le type, sources comprises (vide si valide) | Code (déterministe) | ✓ | — |

**Règle de répartition :** MCP pour ce qui est partagé avec d'autres clients (supports, référentiel) ; fonctions internes pour ce qui est propre à l'application (profils, documents importés, validation).

## Serveur MCP

**Nom :** `course-materials`
**SDK :** SDK MCP officiel TypeScript

**Outils exposés :**

| Outil | Description |
|---|---|
| `search_course_materials` | Recherche sémantique dans les supports, avec filtres (formation, module, compétences) |
| `list_course_materials` | Liste des supports disponibles, avec leur version |
| `get_course_material` | Contenu complet d'un support (version courante) |
| `get_competencies` | Compétences d'une formation et leurs prérequis |

**Ressources exposées :**

| URI | Contenu |
|---|---|
| `material://{id}` | Support au format du canevas |
| `competencies://{training}` | Référentiel de compétences d'une formation |
| `template://course-material` | Schéma du canevas de support |

**Transport :**
- **stdio** pour Claude Desktop (démonstration de réutilisation, avec l'abonnement Claude) ;
- **Streamable HTTP** pour l'API NestJS (le serveur tourne comme un service séparé) : écoute sur `127.0.0.1` seulement, contrôles d'hôte et d'origine, jeton *bearer* partagé avec l'API, ère `2026-07-28` seulement.

`search_course_materials` renvoie toujours les sections en texte encadré, pour le modèle d'un assistant. En HTTP seulement, il les renvoie aussi en données brutes (`structuredContent`, schéma `CourseMaterialSearchResultSchema`), pour l'API qui les encadre elle-même avec sa ligne de citation ; en stdio, un hôte pourrait donner ce JSON brut à son modèle sans le cadre (LLM01).

Le même code sert les deux transports.

**Point de vigilance :** quand Claude Desktop utilise le serveur, les extraits de supports trouvés sont envoyés à Claude (serveurs d'Anthropic). Acceptable avec les données fictives de la V1 ; pour des supports confidentiels (V3), il faudra un client MCP couvert par un contrat adapté.

**Évolution possible :** l'outil de test n'appartient pas à Technobel. Si le prestataire fournit un export ou une API, un second serveur MCP `assessments` (`get_group_results`) pourra l'exposer. En V2, les résultats sont importés en CSV.

## Données

| Donnée | Contenu | Stockage | Volume démo |
|---|---|---|---|
| Référentiel de compétences | Code, intitulé, formation, prérequis, niveaux 0-3 | SQLite (exposé par MCP) | ~25 compétences |
| Supports de cours | Sections typées du canevas (introduction, notion, exercice, piège, convention, résumé ; une section = un morceau indexé, [ADR-0004](adr/0004-canevas-et-decoupage-rag.md)) + métadonnées (formation, module, compétences visées et prérequises, objectifs, **propriétaire**, niveau de confidentialité, version, version du canevas) | ChromaDB `course_materials` + SQLite (versions et support entier, [ADR-0004, révision du 2026-12-11](adr/0004-canevas-et-decoupage-rag.md#révision-du-2026-12-11)) | 6 à 8 supports (Dev + Réseaux) |
| Profils de groupe | Bagage dominant, minorités, dispersion par compétence, participation habituelle (données agrégées, pas de profils nominatifs). Sources : persona prédéfini puis saisie du formateur (V1) ; questionnaire apprenant, questionnaire commanditaire et résultats d'un test technique (V2, [ADR-0003, révision](adr/0003-sources-profil-groupe.md#révision-du-2026-12-09--périmètre-de-la-v1)). Optionnel pour toute génération — [ADR-0003](adr/0003-sources-profil-groupe.md) | SQLite | 2 à 4 groupes contrastés |
| Profils formateurs | Formations enseignées, préférences de plan (durée max. d'un bloc de théorie, durée de journée, pauses), aisance par méthode (à l'aise / à découvrir), méthodes exclues, organisation (V3). Pas de CV ni d'ancienneté | SQLite | 2 à 3 formateurs contrastés |
| Personas de groupe | Parcours d'entrée types, communs à toutes les formations (débutant complet, reconversion, jeune diplômé, renforcement, groupe mixte), en proportions et niveaux estimés « visées / prérequis », qui préremplissent la saisie du formateur ([ADR-0003](adr/0003-sources-profil-groupe.md)) | Fichier `data/personas.json`, validé à l'amorçage et lu par l'API à son démarrage (`GET /group-personas`) ; pas de table en V1 | 5 personas |
| Questionnaire apprenant (V2) | Modèle de questions fermées. Le fichier de réponses importé n'est pas conservé : seul l'agrégat alimente le profil de groupe | Modèle : fichier ; réponses : non stockées | — en V1 |
| Fiches méthode | Méthode, principe, objectifs, public adapté, étapes, durée type, matériel, variantes, version guidée, source ([ADR-0004](adr/0004-canevas-et-decoupage-rag.md)) | ChromaDB `teaching_methods` | 10 à 15 fiches |
| Documents de référence importés | Texte d'un PDF de documentation officielle, découpé hors canevas, avec page et signalement ; le fichier n'est pas conservé ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) | ChromaDB `reference_documents` + SQLite (empreinte, pages) | 1 ou 2 PDF |
| Paramètres par défaut | Règles du plan de cours | Fichier de configuration | 1 jeu |
| Générations | Fiche méthode (exercices compris), plan ou support de cours en JSON, statut, paramètres, sources et versions utilisées ([ADR-0006](adr/0006-parcours-generation.md)) ; les chapitres d'un support sont dans leur propre table, qui sert aussi de file d'attente ([ADR-0010](adr/0010-generation-support-de-cours.md)) | SQLite (colonnes JSON) | — |
| Jeu d'évaluation | Questions + passage attendu | JSON | ~15 questions |

**Données minimales collectées par apprenant**, quelle que soit la source (saisie, questionnaire, test) :

| Donnée | Exemple | Usage |
|---|---|---|
| Secteur d'origine | Comptabilité | Bagage dominant du groupe, analogies |
| Durée d'expérience | 8 ans | Maturité professionnelle du groupe |
| Hard skills | Excel avancé, SQL débutant | Dispersion par compétence, écarts de prérequis |
| Soft skills (auto-déclarées) | Aisance à l'oral, travail en équipe | Choix des méthodes (indicatif) |

Ces données ne sont jamais stockées individuellement : elles sont agrégées dans le profil de groupe.

**Priorité des sources** en cas de contradiction : **saisie du formateur** > résultat de test > questionnaire apprenant (auto-déclaré). Le formateur a toujours le dernier mot. Un persona n'est pas une source : il préremplit la saisie ([ADR-0003](adr/0003-sources-profil-groupe.md)).

**Hiérarchie des paramètres d'un plan** (le plus précis l'emporte) : défauts Technobel < préférences du formateur < paramètres de la demande.

**Données exclues (minimisation RGPD) :** tout ce qui n'est pas dans la liste ci-dessus, notamment nom, coordonnées, âge, genre, nationalité, photo, santé, situation familiale, employeurs et dates exactes.

**Principe du canevas :** les supports fictifs contiennent des éléments qu'un LLM ne peut pas deviner (conventions internes, exercices numérotés, pièges observés). Cela permet de prouver l'apport du RAG (comparaison avec / sans RAG).

## Modèle de données et RGPD

> Analyse de travail, à valider avec le DPO de Technobel. Ce n'est pas un avis juridique.

**Principes appliqués à toutes les données :**
- **Valeurs fermées plutôt que texte libre** (listes de choix, codes du référentiel) : le texte libre laisse fuir des données personnelles (« Julie, ex-comptable, dyslexique ») et rend les données incomparables.
- **Une donnée agrégée reste personnelle si elle permet de reconnaître quelqu'un** (« 1 personne ex-militaire » dans un groupe de 12). D'où un **seuil** : une minorité de moins de 2 personnes est regroupée dans « autres ».
- **Tranches plutôt que valeurs exactes** (expérience « 6-10 ans » plutôt que « 8 ans »).
- **Références plutôt que copies** entre données (un plan pointe vers un groupe, il ne recopie pas son profil).

### Profil de groupe

```ts
GroupProfile {
  groupId: string                                       // UUID généré par le serveur
  trainingCode: "DEV" | "NET"
  size: number                                          // 5 minimum
  backgrounds: { sector: Sector; count: number }[]      // seuil : count >= 2, sinon "OTHER"
  experience: { range: "0-2" | "3-5" | "6-10" | "11+"; count: number }[]
  competencies: { code: CompetencyCode; levels: { 0: n; 1: n; 2: n; 3: n; unknown: n } }[]   // au moins une
  softSkills: { code: SoftSkill; count: number }[]      // auto-déclarées, indicatives ; count >= 2
  participation: "LOW" | "MEDIUM" | "HIGH"
  sources: ("TRAINER" | "TEST" | "QUESTIONNAIRE")[]   // ADR-0003 : plus de CV ; toujours ["TRAINER"] en V1
  version: number     // augmente à chaque modification ; stockée dans le plan
  updatedAt: string   // date ISO
}
```

| Question RGPD | Réponse |
|---|---|
| 1. À quoi sert-elle ? | Adapter méthodes et plans au groupe, détecter les écarts de prérequis |
| 2. En ai-je vraiment besoin ? | Oui pour secteur, compétences, participation (cœur de l'outil). Soft skills utiles mais non indispensables. Minorités seulement au-dessus du seuil |
| 3. Combien de temps la garder ? | Durée de la session + 3 mois pour le bilan, puis suppression ou anonymisation complète (non rattachée au groupe) |
| 4. Puis-je l'effacer sur demande ? | Aucune donnée individuelle stockée, donc pas de ligne à effacer. Retirer la contribution d'une personne (questionnaire, test) supposerait de tracer les contributeurs, ce qui contredit la minimisation : arbitrage à valider avec le DPO |
| 5. À qui est-elle envoyée ? | Au LLM, dans les prompts (Claude via l'API Anthropic en V1, données fictives ; fournisseur autorisé en V3). **Non exposée par le serveur MCP**, donc jamais envoyée à Claude Desktop |
| 6. Qui peut y accéder ? | Le formateur du groupe et le responsable pédagogique. Cloisonnement par la base en V3 (Row-Level Security) |

### Questionnaire apprenant (V2)

L'import du questionnaire repasse en V2 ([ADR-0003, révision](adr/0003-sources-profil-groupe.md#révision-du-2026-12-09--périmètre-de-la-v1)) : en V1, le profil vient du persona et de la saisie du formateur. L'analyse ci-dessous reste valable pour la V2.

Le CV, prévu à l'origine, est **abandonné** ([ADR-0003](adr/0003-sources-profil-groupe.md)) : il n'apportait rien d'utile et imposait un changement de finalité (recrutement → pédagogie). Le questionnaire le remplace : il est collecté **pour** la pédagogie.

```ts
// Les réponses individuelles ne sont jamais stockées : seul l'agrégat alimente le profil de groupe.
// Seules les colonnes des questions connues sont lues ; nom, e-mail et horodatage sont ignorés.
QuestionnaireImport { groupId: string; answers: Map<QuestionCode, AnswerCode>[] }  // en mémoire uniquement
```

**Points d'attention :** questions fermées uniquement, correspondant aux données minimales ; pas de questions sur les « styles d'apprentissage » (théorie réfutée). Si le questionnaire passe par Microsoft Forms sur le compte Technobel, désactiver l'enregistrement du nom des répondants (à vérifier lors de l'implémentation).

| Question RGPD | Réponse |
|---|---|
| 1. À quoi sert-elle ? | Constituer ou enrichir le profil de groupe. Collectée pour la pédagogie : pas de changement de finalité |
| 2. En ai-je vraiment besoin ? | Seulement les données minimales, en questions fermées, sans nom |
| 3. Combien de temps la garder ? | Zéro : le temps de l'import, en mémoire. Seul l'agrégat est conservé, avec le profil de groupe |
| 4. Puis-je l'effacer sur demande ? | Rien d'individuel n'est conservé. Les réponses d'origine restent dans l'outil de formulaire : le formateur les supprime après l'import |
| 5. À qui est-elle envoyée ? | À personne. L'agrégat va au LLM via le profil de groupe |
| 6. Qui peut y accéder ? | Le formateur qui importe, pendant l'import. Les apprenants sont informés dans l'en-tête du questionnaire |

### Résultats de test (V2)

```ts
// Idéalement fournis déjà agrégés par Technobel :
TestResultImport { groupId: string; competencyCode: CompetencyCode; levels: { 0: n; 1: n; 2: n; 3: n } }
```

| Question RGPD | Réponse |
|---|---|
| 1. À quoi sert-elle ? | Alimenter la répartition des niveaux par compétence |
| 2. En ai-je vraiment besoin ? | Optionnel, et seulement si un test **technique** existe : les tests de recrutement actuels sont psychotechniques ([ADR-0003](adr/0003-sources-profil-groupe.md)) |
| 3. Combien de temps la garder ? | Fichier importé supprimé après l'import ; l'agrégat suit le profil de groupe |
| 4. Puis-je l'effacer sur demande ? | Import agrégé : pas de donnée individuelle. Sinon, même arbitrage que pour le profil de groupe |
| 5. À qui est-elle envoyée ? | L'agrégat va au LLM via le profil de groupe ; jamais les résultats individuels |
| 6. Qui peut y accéder ? | Le responsable qui importe ; ensuite, mêmes accès que le profil de groupe |

### Profil formateur

```ts
Trainer {
  trainerId: string                 // UUID généré par le serveur
  displayName: string               // V1 fictif ; V3 issu du SSO ; jamais envoyé au LLM
  // V3 : email et organizationId, via SSO (absents en V1)
  trainings: TrainingCode[]
  planPreferences: { maxTheoryBlockMin: number; dayLengthMin: number; breakEveryMin: number }
  methodComfort: { methodCode: MethodCode; level: "COMFORTABLE" | "TO_DISCOVER" }[]
  excludedMethods: { methodCode: MethodCode; reason?: MethodExclusionReason }[]   // raison fermée ; visible du seul formateur
}
```

**Point d'attention :** l'aisance par méthode est une auto-évaluation. Visible par un responsable, elle pourrait servir à évaluer les formateurs, ce qui n'est pas sa finalité. **Elle est visible uniquement par le formateur.**

| Question RGPD | Réponse |
|---|---|
| 1. À quoi sert-elle ? | Préférences par défaut et adaptation des suggestions à l'aisance du formateur |
| 2. En ai-je vraiment besoin ? | Préférences et aisance : oui. Nom et e-mail : seulement pour la connexion (V3). Pas de CV, d'ancienneté ni de statut |
| 3. Combien de temps la garder ? | Tant que le formateur utilise l'outil ; suppression après 12 mois d'inactivité ou à la fin de la collaboration |
| 4. Puis-je l'effacer sur demande ? | Oui : bouton « supprimer mon profil », qui supprime aussi ses plans (même transaction) |
| 5. À qui est-elle envoyée ? | Préférences et aisance au LLM, **sans nom ni e-mail** |
| 6. Qui peut y accéder ? | Le formateur. Le responsable voit le profil et les formations données, pas l'aisance par méthode |

### Génération (fiche méthode, plan, support de cours)

Toutes les générations sont stockées dans une même table ([ADR-0006](adr/0006-parcours-generation.md)). Le contenu dépend du type ; le plan de cours garde sa structure.

```ts
Generation {
  generationId: string               // UUID généré par le serveur
  trainerId: string
  kind: GenerationKind               // TEACHING_METHOD, LESSON_PLAN ou COURSE_MATERIAL (ADR-0006 révisé)
  status: GenerationStatus           // PENDING_VALIDATION, APPROVED (figée) ou REJECTED
  groupId: string | null             // optionnel dès la création (proposition standard) ; null après la purge du groupe
  groupProfileVersion: number | null // version du profil utilisée (ADR-0003) ; obligatoire si groupId est renseigné
  cacheKey: string | null            // unique par formateur ; null après la purge du groupe et au rejet (CHECK)
  settings: LessonPlanSettings | GenerationSettings
  content: GeneratedTeachingMethod | LessonPlanProposal | CourseMaterialOutline   // JSON, union discriminée sur kind ; chapitres d'un support : table course_material_chapters (ADR-0010)
  sources: ({ materialId: string; version: number } | { referenceDocumentId: string; page: number })[]   // deux tables (ADR-0006, révision)
  validation: { valid: boolean; attempts: number; remainingErrors: RemainingError[] }   // RemainingError = { rule: GenerationViolationRule; location: ViolationLocation }   // codes fermés et entiers : message recalculé à l'affichage
  // ViolationLocation = { day?: number; block?: number; section?: number; exercise?: number }, entiers à partir de 1 ; {} pour toute la génération
  reviewNotes: { criterion: ReviewCriterion; location: string; explanation: string }[]  // avis du juge : toujours [] en V1 (pas de juge)
  createdAt: Date
  validatedAt: Date | null
}

LessonPlanProposal {
  storyline: {                       // fil conducteur (entretien 1 : « trouver un fil conducteur »)
    context: string                  // ex. « l'agence de voyage du groupe » ; aucun nom d'apprenant
    hooks: { day: number; sequence: number; text: string }[]   // rappel du fil par séquence
  }
  days: LessonDay[]
}

// Schéma commun : exercices d'une fiche méthode (si withExercises) et d'un chapitre de support (ADR-0006 révisé)
Exercise {
  competencyCode: CompetencyCode
  targetLevel?: 0 | 1 | 2 | 3        // niveau du référentiel de l'apprenant visé ; exactement l'un des deux :
  bonus?: true                       // targetLevel ou bonus
  statement: string
  solution: string
  solutionStatus: "TO_VERIFY" | "VERIFIED"   // TO_VERIFY posé par le code ; VERIFIED coché un à un par le formateur, la validation attend le dernier
}

CourseMaterialOutline {             // sommaire d'un support de cours généré (ADR-0010)
  title: string
  trainingCode: "DEV" | "NET"
  targetCompetencies: CompetencyCode[]
  runningExample: string            // exemple fil rouge, tiré du bagage dominant s'il y a un profil
  days: { day: number; chapters: { number: number; title: string; objectives: string[]; notions: string[]; mainCompetency: CompetencyCode; pages: number[] }[] }[]
}
// Chapitre : { summary, sections: { section, sources }[] }, sections du canevas 1.1, statut ChapterStatus
// (NOT_STARTED, QUEUED, RUNNING, FAILED, TO_REVIEW, REVIEWED)
```

| Question RGPD | Réponse |
|---|---|
| 1. À quoi sert-elle ? | Aperçu, validation, impression, historique, signalement d'une source modifiée |
| 2. En ai-je vraiment besoin ? | Oui. Le lien vers le groupe seulement pendant la session |
| 3. Combien de temps la garder ? | Le plan peut rester comme ressource pédagogique ; le lien au groupe est supprimé avec le profil de groupe |
| 4. Puis-je l'effacer sur demande ? | Oui, par le formateur ; supprimé avec son profil |
| 5. À qui est-elle envoyée ? | Au LLM uniquement lors d'une correction (et, pour un support, le résumé des chapitres précédents) ; en V1, nulle part ailleurs (aperçu dans l'app seulement) ; en V2, à une sortie d'export choisie par le formateur (Drive ou OneDrive, après avis du DPO) |
| 6. Qui peut y accéder ? | Le formateur auteur, éventuellement le responsable pédagogique |

### Retour d'expérience et notation (bonus)

```ts
Feedback { planId: string; rating: "UP" | "DOWN"; methodCode?: MethodCode; comment?: string }
```

**Point d'attention :** un commentaire libre peut contenir un nom d'apprenant. Protections : avertissement dans l'interface (« ne citez pas d'apprenant »), filtre de détection des prénoms avant enregistrement, ou choix fermés uniquement.

| Question RGPD | Réponse |
|---|---|
| 1. À quoi sert-elle ? | Mesurer la qualité des suggestions, capitaliser ce qui fonctionne |
| 2. En ai-je vraiment besoin ? | La note : oui. Le commentaire : utile mais risqué |
| 3. Combien de temps la garder ? | Durable, mais détaché du formateur et du groupe après la session |
| 4. Puis-je l'effacer sur demande ? | Oui, par son auteur |
| 5. À qui est-elle envoyée ? | Indexée dans ChromaDB (`feedback`), puis envoyée au LLM quand le RAG la retrouve : elle ne doit contenir aucun nom |
| 6. Qui peut y accéder ? | L'auteur ; le RAG de façon anonyme ; en V3, uniquement au sein de son organisation |

### Données non personnelles

| Donnée | Format | RGPD |
|---|---|---|
| Référentiel de compétences | `{ code, label, trainingCode, prerequisites: code[], levelDescriptions }` | Non concerné |
| Supports de cours | Canevas + métadonnées | Pas de donnée personnelle (l'auteur est remplacé par l'organisation). L'enjeu est la confidentialité et la propriété intellectuelle |
| Fiches méthode | `{ code, name, principle, goals, suitedFor, steps, typicalDurationMin, materials, variants, guidedVersion, source }` | Non concerné |
| Paramètres par défaut | `{ maxTheoryBlockMin, dayLengthMin, ... }` | Non concerné |
| Jeu d'évaluation | `{ question, expectedMaterialId, expectedSection }` | Non concerné |

### Points souvent oubliés

- **Journaux de l'application** : des prompts enregistrés pour déboguer contiennent les profils de groupe. Ne pas les enregistrer, ou les masquer, avec une durée de conservation courte.
- **Conservation chez le fournisseur du LLM** : avec l'API payante d'Anthropic, les conditions commerciales prévoient en principe l'absence d'entraînement sur les données et un accord de sous-traitance. La durée de conservation, le lieu de traitement et l'accord lui-même sont à vérifier avant tout usage de données réelles ; sinon, un autre fournisseur sous contrat, hébergé dans l'UE.

### Synthèse

| Donnée | Personnelle ? | Risque | Principale mesure |
|---|---|---|---|
| Profil de groupe | Oui, si le groupe est petit | Moyen | Valeurs fermées, seuil sur les minorités, agrégats |
| Questionnaire apprenant (V2) | Oui (réponses individuelles avant agrégation) | Moyen | Questions fermées, traitement en mémoire, seul l'agrégat est conservé |
| Résultats de test | Oui | Élevé | Import déjà agrégé si possible |
| Profil formateur | Oui | Moyen (usage RH) | Aisance visible par le seul formateur, effacement possible |
| Génération | Indirectement | Faible | Référence au groupe, pas de copie |
| Retour d'expérience | Possible (texte libre) | Moyen | Avertissement, filtre ou choix fermés |
| Supports, référentiel, méthodes | Non | — | Confidentialité, pas RGPD |

## Schéma de la base relationnelle (V1)

15 tables SQLite. Le texte des supports, des fiches méthode, des documents importés et des retours est dans ChromaDB : chaque morceau indexé porte le `materialId` et la `version` du support ([ADR-0004](adr/0004-canevas-et-decoupage-rag.md)), chaque fiche méthode le `code` de `TEACHING_METHODS`, chaque passage d'un PDF le `documentId` et la page ([ADR-0005](adr/0005-ingestion-documents-pdf.md)). Les paramètres par défaut du plan sont dans un fichier de configuration, pas en base.

```mermaid
erDiagram
  TRAININGS ||--o{ COMPETENCIES : contient
  COMPETENCIES ||--o{ COMPETENCY_PREREQUISITES : requiert
  TRAININGS ||--o{ COURSE_MATERIALS : couvre
  COURSE_MATERIALS ||--|{ MATERIAL_VERSIONS : versionne
  MATERIAL_VERSIONS ||--o{ MATERIAL_COMPETENCIES : "vise ou suppose"
  COMPETENCIES ||--o{ MATERIAL_COMPETENCIES : reference
  TRAINERS ||--o{ TRAINER_TRAININGS : enseigne
  TRAININGS ||--o{ TRAINER_TRAININGS : "enseignee par"
  TRAINERS ||--o{ TRAINER_METHODS : "aisance ou exclusion"
  TEACHING_METHODS ||--o{ TRAINER_METHODS : concerne
  TRAINERS ||--o{ LEARNER_GROUPS : anime
  TRAININGS ||--o{ LEARNER_GROUPS : suit
  LEARNER_GROUPS ||--o{ GROUP_COMPETENCY_LEVELS : "niveaux agreges"
  COMPETENCIES ||--o{ GROUP_COMPETENCY_LEVELS : mesure
  TRAINERS ||--o{ GENERATIONS : genere
  LEARNER_GROUPS |o--o{ GENERATIONS : concerne
  GENERATIONS ||--o{ GENERATION_MATERIAL_SOURCES : cite
  MATERIAL_VERSIONS ||--o{ GENERATION_MATERIAL_SOURCES : "est citee"
  GENERATIONS ||--o{ GENERATION_DOCUMENT_SOURCES : cite
  REFERENCE_DOCUMENTS ||--o{ GENERATION_DOCUMENT_SOURCES : "est cite"
  GENERATIONS ||--o{ COURSE_MATERIAL_CHAPTERS : "contient (support)"
  TRAININGS ||--o{ REFERENCE_DOCUMENTS : documente
  TRAININGS {
    string code PK
    string label
  }
  COMPETENCIES {
    string code PK
    string training_code FK "index"
    string label
    json level_descriptions
  }
  COMPETENCY_PREREQUISITES {
    string competency_code PK, FK
    string prerequisite_code PK, FK
  }
  COURSE_MATERIALS {
    string id PK "slug du JSON, ADR-0004"
    string training_code FK
    string title
    string module
    int current_version "CHECK >= 1"
  }
  MATERIAL_VERSIONS {
    int id PK
    string material_id FK "ON UPDATE RESTRICT"
    int version "unique avec material_id, CHECK >= 1"
    string template_version
    string content_hash "SHA-256 du support validé"
    json content "support entier, rempli une fois"
    datetime created_at
  }
  MATERIAL_COMPETENCIES {
    int material_version_id PK, FK
    string competency_code PK, FK "index"
    string kind "TARGET, PREREQUISITE"
  }
  TRAINERS {
    string id PK "UUID"
    string display_name
    int max_theory_block_min
    int day_length_min
    int break_every_min
  }
  TRAINER_TRAININGS {
    string trainer_id PK, FK
    string training_code PK, FK
  }
  TEACHING_METHODS {
    string code PK
    string name
  }
  TRAINER_METHODS {
    string trainer_id PK, FK
    string method_code PK, FK
    string comfort "COMFORTABLE, TO_DISCOVER ; null si exclue"
    boolean excluded "CHECK : exclue sans aisance, sinon aisance"
    string exclusion_reason "seulement si exclue"
  }
  LEARNER_GROUPS {
    string id PK
    string training_code FK
    string trainer_id FK "index"
    int size
    string participation "LOW, MEDIUM, HIGH"
    json backgrounds "secteur, count >= 2"
    json experience "tranches"
    json soft_skills
    json sources "ADR-0003"
    int version "ADR-0003"
    date end_date
    datetime updated_at
  }
  GROUP_COMPETENCY_LEVELS {
    string group_id PK, FK
    string competency_code PK, FK
    int level_0
    int level_1
    int level_2
    int level_3
    int unknown
  }
  GENERATIONS {
    string id PK "UUID"
    string trainer_id FK
    string group_id FK "nullable, SET NULL, index"
    int group_profile_version "ADR-0003 ; CHECK : renseignee si group_id l'est"
    string kind "TEACHING_METHOD, LESSON_PLAN, COURSE_MATERIAL"
    string status "PENDING_VALIDATION, APPROVED, REJECTED"
    string cache_key "nullable ; unique avec trainer_id ; CHECK : null si REJECTED"
    json settings
    json content "trigger : contenu non modifiable si APPROVED"
    boolean valid
    int attempts
    json remaining_errors "rule ferme, location en entiers"
    json review_notes "avis du juge, vide en V1"
    datetime created_at
    datetime validated_at "nullable"
  }
  GENERATION_MATERIAL_SOURCES {
    string generation_id PK, FK "CASCADE"
    int material_version_id PK, FK "RESTRICT, index"
  }
  GENERATION_DOCUMENT_SOURCES {
    string generation_id PK, FK "CASCADE"
    string reference_document_id PK, FK "RESTRICT, index"
    int page PK
  }
  COURSE_MATERIAL_CHAPTERS {
    string generation_id PK, FK "CASCADE"
    int number PK
    string status "NOT_STARTED, QUEUED, RUNNING, FAILED, TO_REVIEW, REVIEWED"
    json content "nullable tant que non genere"
    json remaining_errors
    datetime queued_at "nullable"
    datetime started_at "nullable"
    datetime finished_at "nullable"
  }
  REFERENCE_DOCUMENTS {
    string id PK "UUID"
    string training_code FK
    string title
    string fingerprint "SHA-256, unique par owner et formation"
    int page_count
    json flagged_pages
    string owner
    string confidentiality
    datetime created_at
    datetime deleted_at "nullable : retrait logique"
  }
```

**Choix de modélisation :**
- **En JSON ce qu'on lit d'un bloc, en tables ce qu'on relie ou filtre.** Secteurs, tranches d'expérience et soft skills sont toujours lus ensemble par `get_group_profile` : colonnes JSON de `LEARNER_GROUPS` (1 requête au lieu de 4). Les niveaux par compétence restent en table, car ils servent à la jointure de détection des écarts de prérequis.
- **Valeurs fermées en enum Prisma** (participation, aisance, raison d'exclusion, rôle d'une compétence dans un support, type de génération) : le client refuse toute autre valeur, et un test vérifie que chaque enum reprend exactement la liste Zod. Une contrainte `CHECK` sur `TRAINER_METHODS` n'autorise que deux états : non exclue avec une aisance, ou exclue sans aisance.
- **Identifiants** : UUID générés par le serveur pour les formateurs, les groupes, les générations et les documents importés (lus par des routes : impossible de deviner l'identifiant d'un autre) ; slug du JSON pour les supports (même identité dans Zod, ChromaDB et les générations) ; entier pour les versions de support, unique avec le support.
- **Supports versionnés, jamais écrasés** : une nouvelle version est une nouvelle ligne de `MATERIAL_VERSIONS`. Un trigger refuse toute modification d'une version ; une version citée par une génération ne peut pas être supprimée (RESTRICT). Le slug d'un support ne peut pas être renommé (`ON UPDATE RESTRICT`) : il fait partie des identifiants des morceaux ChromaDB. Numéros de version et version courante : `CHECK >= 1`.
- **Une compétence est visée ou supposée par une version, jamais les deux** : `kind` ne fait pas partie de la clé de `MATERIAL_COMPETENCIES`.
- **Purge d'un groupe** : `GENERATIONS.group_id` passe à `null` (`SET NULL`), et un trigger vide aussi `cache_key` (la clé peut être calculée à partir du groupe). La génération reste comme ressource pédagogique, sans lien avec le groupe, et n'est plus servie par le cache. Une contrainte `CHECK` impose `group_profile_version` dès que `group_id` est renseigné.
- **Cache par formateur** : `cache_key` est unique avec `trainer_id`, jamais pour toute la base : le cache ne sert jamais la génération d'un autre formateur. Le rejet vide `cache_key`, et une contrainte `CHECK` l'impose : une génération rejetée n'est jamais servie et ne bloque pas une nouvelle génération avec la même clé ([ADR-0006, révision](adr/0006-parcours-generation.md#révision-du-2026-12-04)).
- **Génération validée, figée** : un trigger refuse toute modification du **contenu** d'une génération `APPROVED` (`kind`, `content`, `settings`, `status`, `remaining_errors`, `review_notes`, `validated_at`). `group_id` et `cache_key` restent modifiables, pour la purge du groupe, et la suppression reste permise. Tant qu'elle est `PENDING_VALIDATION`, le formateur peut la modifier (revalidée par Zod et les règles déterministes) ([ADR-0006](adr/0006-parcours-generation.md)).
- **Deux tables de sources** : `GENERATION_MATERIAL_SOURCES` (version de support) et `GENERATION_DOCUMENT_SOURCES` (page d'un document importé). Chaque clé étrangère est obligatoire, sans `CHECK` écrit à la main ; une source citée ne peut pas être supprimée (RESTRICT).
- **Documents importés** : l'empreinte SHA-256 est unique par propriétaire et par formation (le même PDF n'est jamais indexé deux fois dans une formation, mais peut l'être dans une autre) ; le formateur atteste que le PDF ne contient pas de données personnelles ([ADR-0005, révision du 2026-12-07](adr/0005-ingestion-documents-pdf.md#révision-du-2026-12-07)) ; le fichier n'est pas conservé, seul son texte découpé est dans ChromaDB. Un document n'est jamais supprimé mais **retiré** : ses morceaux quittent ChromaDB et `deleted_at` est renseigné ; réimporter le même fichier le réactive ([ADR-0005, révision](adr/0005-ingestion-documents-pdf.md#révision-du-2026-12-04)).
- **Suppression d'un formateur** : `GENERATIONS.trainer_id` est en RESTRICT. L'API supprime d'abord ses générations et ses groupes, puis le formateur, dans une même transaction (pas d'anonymisation).
- **Erreurs restantes** : `remaining_errors` ne contient qu'un code fermé et une position en entiers (`{ rule, location }`), aucun texte écrit par le LLM. Le message de la violation sert seulement à la boucle de correction ; il est recalculé à l'affichage. Les avis du juge (`review_notes`) contiendraient du texte du LLM : la colonne reste vide en V1 (pas de juge, [ADR-0006, révision](adr/0006-parcours-generation.md#révision-du-2026-12-09)).
- **Chapitres d'un support généré** : une ligne par chapitre dans `COURSE_MATERIAL_CHAPTERS`, supprimée avec sa génération. La table sert aussi de **file d'attente** : un seul worker dans l'API prend le chapitre `QUEUED` le plus ancien ; au démarrage, les chapitres `RUNNING` passent en `FAILED` ([ADR-0010](adr/0010-generation-support-de-cours.md)).
- **Contraintes écrites à la main** : Prisma ne modélise ni les `CHECK` ni les triggers. Ils sont ajoutés dans les migrations et testés ; une migration qui reconstruit une de ces tables doit les reprendre.
- **Index sur les clés étrangères** (SQLite ne les crée pas automatiquement) : un index sur chaque clé étrangère qui n'est pas en tête d'une clé primaire, dont `COMPETENCIES(training_code)`, `LEARNER_GROUPS(trainer_id)`, `GENERATIONS(group_id)`, `GENERATION_MATERIAL_SOURCES(material_version_id)`, `GENERATION_DOCUMENT_SOURCES(reference_document_id)`, `REFERENCE_DOCUMENTS(training_code)` ; `GENERATIONS(trainer_id)` est couvert par l'index unique `(trainer_id, cache_key)`.
- **Réglages SQLite** : `PRAGMA foreign_keys = ON` (désactivé par défaut, indispensable à l'intégrité référentielle) et `PRAGMA journal_mode = WAL` (lectures pendant les écritures).
- **Prérequis** : directs en V1 ; prérequis indirects possibles plus tard par une requête récursive (`WITH RECURSIVE`).
- **Hors V1** : `ORGANIZATIONS`, `organization_id` et `email` (V3), retours d'expérience (bonus). La colonne `sources` du profil de groupe existe en V1, mais vaut toujours `["TRAINER"]` (questionnaire en V2, ADR-0003 révisé).

## Performance et optimisation

En V1, les requêtes SQLite prennent moins d'une milliseconde. **Le LLM représente plus de 95 % du temps de réponse et la quasi-totalité du coût** (facturation au token) : c'est là que se jouent les gains.

| Étape | Temps typique (ordre de grandeur) |
|---|---|
| Requêtes SQLite | < 1 ms |
| Recherche ChromaDB (embedding de la question + recherche) | quelques dizaines de ms |
| Appel au serveur MCP | quelques ms |
| Génération par le LLM | plusieurs secondes, × le nombre de corrections |
| Chapitre d'un support de cours | jusqu'à quelques minutes (délai maximal 3 min) : traité en file d'attente, sans bloquer le formateur |

| Optimisation | Gain | Effort |
|---|---|---|
| **Cache des résultats** : même groupe, notion, paramètres et versions de supports → plan déjà généré renvoyé (`cache_key`) | Très fort en démo, réduit le coût | Faible |
| **Lectures en parallèle** (profils, recherche supports, recherche méthodes) avec `Promise.all` | Quelques centaines de ms | Très faible |
| **Contexte limité** : 4 à 5 extraits les plus pertinents, filtrés par métadonnées | Prompt plus court, réponse plus rapide et souvent meilleure | Faible |
| **Erreurs de validation précises** pour une correction du premier coup | Moins d'appels de correction | Prévu |
| **Streaming** de la réponse vers l'interface | Temps perçu fortement réduit | Moyen (géré par le SDK Anthropic) |
| **Choix du modèle après tests** (Haiku 5.5, Sonnet 5.5 ou Opus 5.5, Opus au maximum) | Coût et temps de réponse ajustés à la qualité mesurée | Faible (une ligne de configuration) |
| **Cache de prompt** sur le prompt système et les définitions d'outils | Moins de tokens facturés à chaque appel | Faible |
| **Modèle d'embeddings chargé une fois** au démarrage | Évite plusieurs secondes par requête | Très faible |
| **Réindexation des seules sections modifiées** (hachage par section) | Mises à jour de supports plus rapides | Moyen |

---

# Cas d'application

| # | Utilisateur | Déclencheur | Traitement | Résultat attendu | Priorité |
|---|---|---|---|---|---|
| CA1 | Formateur | Prépare une notion, pour un groupe ou non | **Workflow** : profils formateur et groupe (optionnel) → recherche dans le support → recherche de méthodes → proposition structurée → validation déterministe et correction ([ADR-0006](adr/0006-parcours-generation.md)) | Fiche méthode **autonome** : déroulé minuté, consignes, matériel, variante, justification sourcée **et la matière** adaptée à la méthode | P1 |
| CA2 | Formateur | Doit planifier X heures sur Y jours avec des activités imposées | **Workflow** : génération du plan et de son fil conducteur → validation déterministe → correction si besoin (max. 3 fois) | Plan valide respectant toutes les contraintes, avec les supports cités et un **fil conducteur** (contexte ou histoire qui relie les séquences, inspiré du bagage dominant du groupe) ; erreurs restantes affichées si échec | P1 |
| CA3 | Formateur | Demande un plan sans préciser de paramètres | Application des préférences du formateur, puis des valeurs par défaut, affichées comme telles | Plan valide, paramètres appliqués visibles et modifiables | P1 |
| CA4 | Formateur | Souhaite décrire son groupe | Saisie de la taille, choix d'un persona de parcours d'entrée et des compétences visées, qui préremplissent un formulaire à cocher (expérience, secteurs, niveaux estimés), puis ajustement ; profil modifiable à tout moment ([ADR-0003](adr/0003-sources-profil-groupe.md)) | Profil de groupe enregistré, réutilisable et versionné | P1 |
| CA5 | Formateur | Une génération est prête (méthode, plan, support de cours) | Rendu HTML échappé de la sortie JSON → retouche éventuelle du JSON → **validation du formateur** ([ADR-0006, révision](adr/0006-parcours-generation.md#révision-du-2026-12-14)) | Aperçu en onglets dans l'app ; une génération validée ne change plus | P1 |
| CA6 | Formateur / responsable | Nouveau support au format du canevas | Validation du schéma → découpage → embeddings → indexation (par `npm run index` en V1 ; import depuis l'écran en V2) | Support consultable et utilisé par l'assistant | P1 |
| CA7 | Formateur / responsable | Support modifié | Nouvelle version → suppression des anciens morceaux → réindexation | Seule la version courante est utilisée par le RAG | P1 |
| CA8 | Formateur | Prépare une séance dont certains prérequis ne sont pas acquis | `detect_prerequisite_gaps` | Alerte : « X apprenants n'ont pas le prérequis Y » + proposition de mise à niveau | P1 |
| CA9 | Formateur | Rouvre un plan dont le support a changé | Comparaison des versions | Signalement « plan construit sur la v2, support en v3 » | P2 |
| CA10 | Formateur | Interroge les supports depuis Claude Desktop | Claude Desktop (agent) → serveur MCP (stdio) | Réponses sourcées depuis les supports, sans développement supplémentaire | P2 (démo MCP) |
| CA11 | Formateur | Pose une question libre (« mon groupe a décroché sur les VLAN hier, j'ai 1h30 demain, que faire ? ») | **Agent** : le LLM choisit ses outils (profils, supports, méthodes, écarts de prérequis) jusqu'à pouvoir répondre ; nombre d'étapes limité | Réponse argumentée et sourcée, adaptée au groupe et au formateur | P2 (bonus si le temps manque) |
| CA12 | Formateur | Arrive dans l'app | Sélection du formateur (connexion simulée en V1) → chargement de son profil | Préférences, formations et groupes du formateur disponibles | P1 |
| CA13 | Formateur | Veut changer ses habitudes de travail | Modification de ses préférences de plan, de son aisance par méthode et des méthodes exclues | Préférences appliquées par défaut aux demandes suivantes | P1 |
| CA14 | Formateur peu expérimenté en pédagogie | Demande une méthode qu'il n'a jamais pratiquée | Prise en compte de son aisance par méthode | Version simplifiée et très guidée de la méthode (ex. premier jeu de rôle) | P1 |
| CA15 | Formateur | Juge une suggestion | Notation 👍/👎 | Indicateur de qualité des suggestions | Bonus |
| CA16 | Formateur | Après la séance | Saisie d'un retour d'expérience → collection ChromaDB `feedback` | Retours réutilisés dans les suggestions suivantes | Bonus |
| CA17 | Formateur | Veut faire travailler son groupe en binômes | Lecture de la dispersion des niveaux dans le profil agrégé → proposition d'une méthode en binômes (ex. binômes de niveaux différents, rôle de « transmetteur » pour les plus avancés) | Méthode en binômes adaptée au groupe ; **le formateur compose lui-même les binômes** (Tandem ne connaît aucun niveau individuel) | Bonus |
| CA18 | Formateur | Dispose des résultats d'un test d'entrée **technique** (seulement si un tel test existe) | Import CSV → calcul de la dispersion par compétence | Profil de groupe enrichi | V2 |
| CA19 | Responsable | Support existant au format libre (PDF, PPTX, DOCX) | Extraction → structuration selon le canevas (texte original conservé) → métadonnées proposées → validation humaine | Support normalisé, champs manquants marqués « à compléter » | V2 |
| CA20 | — | — | **Abandonné** ([ADR-0003](adr/0003-sources-profil-groupe.md)) : l'extraction des CV n'apporte pas d'information utile et imposait un changement de finalité | — | — |
| CA21 | Formateur | Rouvre un plan déjà généré | Consultation de l'historique rattaché au formateur | Liste de ses plans, avec leurs paramètres et versions de supports | V2 |
| CA22 | Système | Support confidentiel à traiter | Routage vers le fournisseur LLM autorisé selon le niveau de confidentialité | Aucune donnée confidentielle envoyée vers une API non autorisée | V3 |
| CA23 | Formateur externe | Utilise ses propres supports (propriété de sa société) | Supports rattachés à une organisation propriétaire ; recherche filtrée sur les supports accessibles à l'utilisateur | Les supports d'une organisation ne sont jamais proposés à une autre | V3 |
| CA24 | Formateur interne ou externe | Connexion réelle | SSO (OpenID Connect) via un fournisseur d'identité ; rattachement à une organisation | Accès limité à ses données et aux supports de son organisation | V3 |
| CA25 | Coach / responsable de groupe | Veut renforcer la cohésion d'un groupe | **Workflow** : profil de groupe (dont soft skills agrégées) + corpus d'activités de groupe (RAG) → proposition | Activité de teambuilding ou atelier de soft skills adapté au groupe (durée, format, objectif), sans évaluation individuelle | V2 |
| CA26 | Formateur | A fait remplir le questionnaire apprenant | Import du fichier de réponses → lecture des seules colonnes connues → agrégation en mémoire avec seuil → fusion (formateur > test > questionnaire) | Profil de groupe enrichi, aucune réponse individuelle conservée | V2 ([ADR-0003, révision du 2026-12-09](adr/0003-sources-profil-groupe.md#révision-du-2026-12-09--périmètre-de-la-v1)) |
| CA27 | Formateur | Veut réutiliser une description de groupe | Enregistrement d'un persona personnalisé à partir d'un profil : à revoir, un persona est en proportions et un profil en effectifs ([ADR-0003, révision « personas »](adr/0003-sources-profil-groupe.md#révision-du-2026-12-09--personas)) | Persona proposé lors des prochaines créations de profil | Bonus |
| CA28 | Formateur | Veut adapter le questionnaire apprenant | Modification du modèle (questions fermées, liées aux données minimales) | Questionnaire adapté, toujours importable | V2 |
| CA29 | Formateur | Importe un PDF de documentation officielle, en attestant qu'il ne contient pas de données personnelles | Signature, taille et pages vérifiées → texte extrait → caractères invisibles retirés → formules suspectes signalées → empreinte → découpage hors canevas → indexation `reference_documents` ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) | Document disponible pour les supports de cours générés et l'agent ; pages suspectes montrées au formateur ; même PDF jamais indexé deux fois dans une formation, sauf s'il a été retiré : il est alors réactivé ; un document retiré quitte la recherche, ses générations gardent leur source ([ADR-0005, révision](adr/0005-ingestion-documents-pdf.md#révision-du-2026-12-04), [révision du 2026-12-07](adr/0005-ingestion-documents-pdf.md#révision-du-2026-12-07)) | P1 |
| CA30 | Formateur | Veut un nouveau support de cours sur une notion (ex. les signals Angular), sur un ou plusieurs jours | **Workflow** en deux étapes ([ADR-0010](adr/0010-generation-support-de-cours.md)) : profil (optionnel) + document de référence déjà importé → **sommaire** par jours (exemple fil rouge, 12 chapitres au plus) → validation du formateur → **chapitres en file d'attente**, un à la fois, chacun avec le résumé des précédents → validation (chaque section cite une source, exercices par niveau) → correction → relecture | Support reformulé pour le groupe, ou standard sans profil, avec ses sources page par page ; le formateur peut s'absenter pendant la rédaction et relire ensuite | P1 |
| CA31 | Formateur | Veut des exercices sur une notion | Case « Ajouter des exercices par niveau » dans la demande de **fiche méthode** (`withExercises`) ; mêmes règles dans chaque chapitre d'un support : des exercices sur la notion, un par niveau de 0 à 3, plus un bonus (`checkExerciseCoverage`, [ADR-0006, révision du 2026-12-15](adr/0006-parcours-generation.md#révision-du-2026-12-15)) | Exercices sur la notion, un par niveau et un bonus, avec un diagramme quand la notion se dessine ([ADR-0016](adr/0016-diagrammes-mermaid.md)) ; chaque corrigé marqué « à vérifier » jusqu'à la validation du formateur | P1 |
| CA32 | Formateur | Veut exporter une génération validée | Port `DocumentExporter`, premier adaptateur côté serveur (PPTX, Google Drive ou OneDrive) ; OAuth par formateur | Génération validée exportée vers la sortie choisie | V2 |
| CA33 | Commanditaire | Décrit le groupe attendu | Questionnaire commanditaire → nouvelle source du profil (place dans la priorité à définir) | Profil de groupe enrichi | V2 |
| CA34 | Formateur | Veut un support de cours à partir d'une page web officielle | Import par URL (liste de domaines autorisés, protection SSRF) → même pipeline que le PDF | Support sourcé sur la page | V2 |

---

# Flux métier

```mermaid
flowchart LR
    A[Recrutement<br/>offre, inscription,<br/>entretien, test éventuel] --> B[Démarrage<br/>de la formation]

    subgraph T [Tandem]
        C[Profil de groupe<br/>optionnel] --> D[Préparation<br/>méthode, plan,<br/>support de cours] --> E[Aperçu, validation<br/>et impression]
    end

    B --> C
    A -. V2 : test technique .-> C
    Q[Questionnaire<br/>apprenant] -. V2 .-> C
    DOC[PDF de documentation<br/>officielle] --> D
    E --> F[Séance<br/>donnée]
    F -. séance suivante .-> D
```

**Point important :** l'application n'intervient **pas** dans la sélection des candidats (étape de recrutement). Elle aide la préparation pédagogique uniquement (voir Hypothèses, AI Act).

---

# Flux produit

## Vue d'ensemble : routage

```mermaid
flowchart TD
    R[Demande du formateur] --> T{Type de demande}
    T -- Fiche méthode, plan,<br/>support de cours --> W[Workflow de génération]
    T -- Question libre --> AG[Agent]

    W --> C1[Profils formateur + groupe optionnel<br/>écarts de prérequis]
    C1 --> C2[RAG : supports via MCP,<br/>fiches méthode, PDF importés]
    C2 --> C3[Extraits encadrés<br/>donnée non fiable]
    C3 --> G[LLM : génération JSON<br/>schéma selon le type]
    G --> VAL{validate_generation<br/>règles du type + sources}
    VAL -- Erreurs, moins de 3 corrections --> FIX[LLM : correction<br/>à partir des erreurs]
    FIX --> VAL
    VAL -- Valide, ou 3 corrections faites --> OUT[Aperçu HTML échappé<br/>erreurs restantes]
    OUT --> V{Validation du formateur}
    V -- Validée --> EXP[Contenu figé<br/>export en V2]
    V -- Rejetée --> NO[Rien n'est utilisé]

    AG --> LOOP[LLM choisit un outil<br/>function calling]
    LOOP --> TOOLS[Outils : profils, supports,<br/>méthodes, PDF importés, écarts]
    TOOLS --> LOOP
    LOOP --> ANS[Réponse sourcée]
```

## Workflow d'une génération (détail)

```mermaid
sequenceDiagram
    actor F as Formateur
    participant UI as Front Angular
    participant WF as API NestJS (workflow)
    participant DB as SQLite
    participant MCP as Serveur MCP course-materials
    participant VDB as ChromaDB
    participant LLM as LLM (Claude via SDK Anthropic)

    F->>UI: Demande (type, notion, groupe optionnel, paramètres optionnels)
    UI->>WF: POST /generations
    WF->>DB: get_trainer_profile, get_group_profile, get_default_settings
    DB-->>WF: profils + paramètres
    WF->>DB: detect_prerequisite_gaps
    DB-->>WF: écarts de prérequis
    WF->>MCP: search_course_materials
    MCP->>VDB: recherche filtrée
    VDB-->>MCP: passages + versions
    MCP-->>WF: passages
    WF->>VDB: search_teaching_methods, search_reference_documents (support de cours)
    VDB-->>WF: fiches méthode, passages des PDF
    WF->>LLM: contexte + extraits encadrés + schéma JSON du type
    LLM-->>WF: proposition (JSON structuré)
    WF->>WF: validate_generation (déterministe, sources comprises)
    loop Tant que des règles sont violées (max. 3 corrections)
        WF->>LLM: règles violées
        LLM-->>WF: proposition corrigée
        WF->>WF: validate_generation
    end
    WF->>DB: génération PENDING_VALIDATION + sources et versions
    WF-->>UI: proposition, erreurs restantes
    UI-->>F: aperçu
    F->>UI: Retouche éventuelle, puis Valider
    UI->>WF: POST /generations/{id}/approve
    WF->>DB: statut APPROVED (contenu figé)
```

## Support de cours : sommaire puis chapitres en file (détail)

Le parcours ci-dessus sert deux fois ([ADR-0010](adr/0010-generation-support-de-cours.md)) : une fois pour le sommaire, puis une fois par chapitre. La rédaction des chapitres ne bloque pas le formateur.

```mermaid
flowchart TD
    A[Demande : notion, document de référence<br/>déjà importé, groupe optionnel] --> B[Parcours commun :<br/>sommaire par jours, exemple fil rouge]
    B --> C{Le formateur valide<br/>le sommaire ?}
    C -- Retouche --> B
    C -- Oui --> D[Chapitres créés<br/>NOT_STARTED]
    D --> E[Générer tous les chapitres<br/>QUEUED]
    E --> W[Worker de l'API : un chapitre à la fois,<br/>dans l'ordre, délai 3 min]
    W --> P[Parcours commun : chapitre<br/>+ résumé des précédents]
    P -- Valide ou 3 corrections --> R[TO_REVIEW]
    P -- Erreur ou délai dépassé --> X[FAILED : relancer]
    X --> E
    R --> L{Le formateur relit<br/>et corrige}
    L --> OK[REVIEWED]
    OK --> S{Tous les chapitres relus ?}
    S -- Oui --> V[Support validé :<br/>sources écrites, corrigés vérifiés]
```

Le front relit l'état des chapitres toutes les 5 s tant qu'un chapitre est en file ou en cours. Un seul support par formateur peut avoir des chapitres en file.

## Agent question libre (détail)

```mermaid
sequenceDiagram
    actor F as Formateur
    participant UI as Front Angular
    participant AG as API NestJS (agent)
    participant LLM as LLM (Claude via SDK Anthropic)
    participant T as Outils (SQLite, MCP, ChromaDB)

    F->>UI: Question libre
    UI->>AG: POST /questions
    AG->>LLM: question + définition des outils
    loop Jusqu'à la réponse (nombre d'étapes limité)
        LLM->>AG: appel d'outil choisi par le LLM
        AG->>T: exécution
        T-->>AG: résultat
        AG->>LLM: résultat de l'outil
    end
    LLM-->>AG: réponse finale + sources
    AG-->>UI: réponse
    UI-->>F: réponse sourcée
```

---

# Architecture

## Style d'architecture

**Monolithe modulaire, en architecture hexagonale (ports et adaptateurs), avec un DDD léger. Pas de CQRS ni de microservices. Seul le serveur MCP est un processus séparé.**

| Approche | Retenue ? | Raison |
|---|---|---|
| **Monolithe modulaire** | Oui | Un seul déploiement, adapté à un projet solo de 2 semaines. Chaque module NestJS correspond à un contexte métier aux frontières nettes, ce qui permet d'en extraire un plus tard si besoin |
| **Hexagonale (ports / adaptateurs)** | Oui, limitée aux remplacements prévus | La feuille de route prévoit de remplacer plusieurs dépendances (LLM, sources de profil, ingestion, identité). Le métier dépend d'interfaces, pas des fournisseurs. **Règle : un port = un remplacement prévu dans la feuille de route** |
| **DDD** | Léger | *Stratégique* : contextes délimités et langage commun (glossaire ci-dessous). *Tactique* : seulement là où il y a de vraies règles métier, notamment l'agrégat `LessonPlan` et ses invariants (durées, alternance, blocs de théorie), et les règles de chaque type de génération (méthode, capsule, exercices). Le reste est du CRUD simple |
| **CQRS** | Non | Pas de besoin de modèles de lecture et d'écriture séparés, ni d'event sourcing. La séparation naturelle entre ingestion (écriture) et recherche RAG (lecture) existe déjà sans le formaliser |
| **Microservices** | Non | Surcoût d'infrastructure injustifié. Le serveur MCP est séparé parce que le protocole l'impose (clients multiples), pas par principe |

Une responsabilité par fichier, Compose Method, verbes fermés et rangement par fonctionnalité dans `teaching-assistant` : [ADR-0015](adr/0015-structure-du-back.md).

### Orchestration IA : workflow et agent

| Pattern | Où | Rôle |
|---|---|---|
| **Routage** | Entrée de `teaching-assistant` | Oriente la demande vers le bon workflow ou vers l'agent |
| **Chaînage** | Workflow de génération (méthode, plan, support de cours) ; support : sommaire puis chapitres | Étapes fixes, chacune préparant la suivante |
| **Évaluateur-optimiseur** | Workflow de génération, tous types | Le LLM génère, le code valide (règles du type et sources), le LLM corrige (max. 3 tentatives) |
| **Juge LLM** | Pas en V1 ([ADR-0006, révision](adr/0006-parcours-generation.md#révision-du-2026-12-09)) | En option si le contenu reste mauvais malgré les prompts : un second appel relirait la génération, avis non bloquants |
| **File d'attente** | Chapitres d'un support de cours ([ADR-0010](adr/0010-generation-support-de-cours.md)) | Une table SQLite sert de file, un seul worker dans l'API ; le front relit l'état toutes les 5 s |
| **Agent** | Questions libres ; Claude Desktop via MCP | Le LLM choisit ses outils ; nombre d'étapes limité |

### Contextes délimités (modules)

| Module | Responsabilité | Version |
|---|---|---|
| `course-materials` | Supports, versions, indexation ; documents de référence importés (PDF, non exposés par MCP) ; supports exposés par le serveur MCP | V1 (import par URL et ingestion libre en V2) |
| `competencies` | Référentiel de compétences et prérequis | V1 |
| `learner-groups` | Profils de groupe, personas et sources (saisie, questionnaire apprenant, questionnaire commanditaire, résultats de test) | V1 pour la saisie ; questionnaires et test en V2 |
| `trainers` | Profil et préférences du formateur, historique de ses générations ; identité (simulée en V1) | V1 (SSO en V3) |
| `teaching-assistant` | Routage, workflow de génération (méthode, plan, support de cours), file d'attente des chapitres, validation, agent | V1 |
| `export` | Export d'une génération validée par le port `DocumentExporter` (technique, pas un contexte métier) ; en V1, l'impression se fait dans le front | V2 (PPTX, Drive, OneDrive) |
| `organizations` | Propriété des supports, cloisonnement, rôles | V3 |
| `group-activities` | Activités de groupe (teambuilding, ateliers de soft skills), corpus d'activités | V2 |

### Ports prévus

| Port | Adaptateur V1 | Adaptateur futur |
|---|---|---|
| `LlmProvider` | Claude (API Anthropic, SDK officiel) | Autre fournisseur sous contrat (hébergé dans l'UE), routage selon la confidentialité ; faux fournisseur pour les tests |
| `VectorStore` | ChromaDB | — (isolé pour les tests) |
| `CourseMaterialSearch` | Client MCP du serveur `course-materials` ([ADR-0002, révision](adr/0002-version-sdk-mcp.md#révision-du-2026-12-12)) | — (faux pour les tests) |
| `GroupProfileSource` | Pas de port en V1 : `learner-groups` enregistre la saisie du formateur | Saisie et import du questionnaire apprenant, puis questionnaire commanditaire et résultats de test (V2) — [ADR-0003, révision](adr/0003-sources-profil-groupe.md#révision-du-2026-12-09--périmètre-de-la-v1) |
| `DocumentExtractor` | PDF, avec unpdf ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) | Page web (URL), PPTX, DOCX |
| `DocumentExporter` | Pas de port en V1 : aperçu dans l'app seulement ([ADR-0006, révision](adr/0006-parcours-generation.md#révision-du-2026-12-14)) | PPTX, Google Drive ou OneDrive (V2, côté serveur) ; sorties filtrées selon la confidentialité (V3) |
| `IdentityProvider` | Sélection d'un formateur fictif | SSO OpenID Connect (ex. Keycloak, ou Microsoft Entra ID si Technobel l'utilise) |

### Dépendances

```mermaid
flowchart LR
    UI[Front Angular] --> CTRL[Contrôleurs REST]
    CTRL --> APP[Cas d'usage<br/>routage, workflows, agent]
    APP --> DOM[Domaine<br/>Generation, LessonPlan,<br/>règles, GroupProfile...]
    APP --> PORTS[Ports<br/>interfaces]
    ADP[Adaptateurs<br/>Anthropic, ChromaDB, SQLite,<br/>unpdf, MCP] -. implémentent .-> PORTS
```

Le domaine ne dépend de rien : il ne connaît ni Anthropic, ni ChromaDB, ni NestJS.

### Glossaire (langage commun FR → code)

| Métier (FR) | Code (EN) |
|---|---|
| Support de cours | `CourseMaterial` |
| Section de support (une section = un morceau indexé, ADR-0004) | `CourseMaterialSection` ; telle qu'indexée : `IndexedSection` |
| Morceau indexé (dans ChromaDB) | `chunk` (identifiant : `chunkId`) |
| Recherche dans les supports (port de l'API, par le serveur MCP, n° 20) | `CourseMaterialSearch` ; la recherche envoyée à l'outil : `CourseMaterialSearchQuery` |
| Section trouvée par la recherche (identifiants, version, texte brut) | `FoundSection` |
| Extrait (passage d'un support ou d'un document importé donné au LLM, à citer ; à ne pas confondre avec l'extraction du texte d'un PDF, `DocumentExtractor`) | `excerpt` (`materialExcerpts`, `documentExcerpts`) |
| Canevas | `Template` |
| Formation | `Training` |
| Compétence / référentiel | `Competency` / `CompetencyFramework` |
| Groupe d'apprenants (l'entité, en base) | `LearnerGroup` |
| Profil de groupe (sa description agrégée) | `GroupProfile` |
| Bagage dominant | `dominantBackground` |
| Secteur d'origine | `Sector` |
| Tranche d'expérience | `ExperienceRange` |
| Soft skill (auto-déclarée) | `SoftSkill` |
| Persona (groupe type qui préremplit le profil) | `GroupPersona` |
| Préremplissage du profil par un persona (`applyPersona`) | `PersonaPrefill` |
| Type de source d'un profil (formateur, test, questionnaire ; seul `TRAINER` en V1) | `GroupProfileSourceKind` |
| Raison d'exclusion d'une méthode | `MethodExclusionReason` |
| Fiche méthode | `TeachingMethod` |
| Proposition de fiche méthode (sortie du LLM, avant validation, n° 25) | `TeachingMethodProposal` |
| Fiche méthode générée, telle qu'enregistrée (corrigés avec leur statut, n° 25) | `GeneratedTeachingMethod` |
| Public adapté (d'une fiche méthode) | `suitedFor` |
| Participation habituelle | `participation` |
| Hétérogénéité du groupe (niveaux très différents) | `heterogeneity` |
| Plan de cours | `LessonPlan` |
| Bloc (de plan) | `LessonBlock` |
| Paramètres du plan | `LessonPlanSettings` |
| Journée (de plan) | `LessonDay` |
| Fil conducteur | `Storyline` |
| Rappel du fil conducteur (dans une séquence) | `StorylineHook` |
| Notion (enseignée dans un bloc de théorie, revue dans un récap) | `notion` |
| Proposition de plan (sortie du LLM, avant validation) | `LessonPlanProposal` |
| Génération enregistrée (fiche méthode, plan ou support de cours) | `Generation` |
| Type de génération (`TEACHING_METHOD`, `LESSON_PLAN`, `COURSE_MATERIAL`) | `GenerationKind` |
| Statut d'une génération (en attente, validée, rejetée) | `GenerationStatus` |
| Règle violée (résultat de la validation, toute génération) | `GenerationViolation` (remplace `LessonPlanViolation`) |
| Position d'une règle violée (jour, bloc, section, exercice) | `ViolationLocation` |
| Erreur restante (règle violée enregistrée, sans message : `{ rule, location }`) | `RemainingError` |
| Source d'une génération : version de support / page d'un document importé | `GenerationMaterialSource` / `GenerationDocumentSource` |
| Avis du juge LLM (non bloquant ; aucun en V1) | `ReviewNote` |
| Exercice (fiche méthode ou chapitre ; niveau visé ou bonus) | `Exercise` |
| Exercice tel que proposé par le LLM (sans statut du corrigé, n° 25) | `ExerciseProposal` |
| Demande d'exercices dans une fiche méthode | `withExercises` |
| Diagramme (source Mermaid d'un énoncé, d'un corrigé ou d'une section, ADR-0016) | `diagram` (`statementDiagram`, `solutionDiagram`) ; son service de dessin : `DiagramRenderer` |
| Sommaire d'un support de cours généré | `CourseMaterialOutline` |
| Chapitre d'un support généré / son statut | `CourseMaterialChapter` / `ChapterStatus` |
| Exemple fil rouge (d'un support généré) | `runningExample` |
| Origine d'un support (rédigé ou généré) | `MaterialOrigin` |
| Statut d'un corrigé (à vérifier, vérifié) | `SolutionStatus` |
| Document de référence importé (PDF) | `ReferenceDocument` |
| Morceau d'un document de référence, tel qu'indexé (ADR-0005) | `IndexedReferenceChunk` (identifiant : `referenceChunkId`, `{documentId}:p{page}#{index}`) |
| Question du jeu d'évaluation du RAG (avec sa section attendue) | `RagEvaluationCase` (le jeu : `data/rag-evaluation.json`) |
| Cas du jeu d'évaluation hostile (famille d'attaque, résultats acceptés ; n° 13b) | `HostileEvaluationCase` (le jeu : `data/hostile-evaluation.json`) |
| Résultat d'un cas hostile (fuite, texte interdit, échec, fiche avec erreurs, fiche valide, refus) | `HostileOutcome` |
| Sortie d'export (port, V2) | `DocumentExporter` |
| Rôle d'une compétence dans un support (visée ou prérequise) | `MaterialCompetencyKind` |
| Écart de prérequis | `PrerequisiteGap` |
| Organisation propriétaire | `Organization` |
| Formateur / préférences | `Trainer` / `TrainerPreferences` |
| Identité du formateur courant (session, ADR-0009) | `TrainerIdentity` (`{ trainerId, displayName }`) |
| Aisance par méthode | `MethodComfort` |
| Question libre | `OpenQuestion` |

## Composants

Briques du produit, selon les rôles MCP : l'**hôte** est l'application qui pilote le modèle et contient un **client MCP** ; le client se connecte au **serveur MCP**, qui donne accès aux **données**.

| Catégorie | Composant | Rôle |
|---|---|---|
| **Interface** | Front Angular | Interface du formateur : connexion simulée, profil et préférences, profil de groupe, demandes (méthode, plan, support de cours, question libre), aperçu, validation, impression, liste des supports, import des PDF |
| **Interface** (démo) | Claude Desktop | Interface conversationnelle existante, utilisée pour montrer la réutilisation du serveur MCP |
| **Hôte** | API NestJS | Cœur de l'application : routage des demandes, workflow de génération (méthode, plan, support de cours), file d'attente des chapitres, agent (questions libres), outils internes (profils, écarts de prérequis, validation des générations, documents importés), import des PDF, API REST |
| **Hôte** (démo) | Claude Desktop | Pilote Claude et décide lui-même des outils MCP à appeler (comportement d'agent) |
| **Client MCP** | Client MCP de l'API NestJS | Connecte l'hôte au serveur `course-materials` (SDK MCP TypeScript, Streamable HTTP) |
| **Client MCP** (démo) | Client MCP intégré à Claude Desktop | Lance et interroge le serveur `course-materials` en local (stdio) |
| **Modèle** | Claude (API Anthropic, SDK officiel), modèle choisi après tests, au plus Opus 5.5 | Générations (sorties JSON), corrections, raisonnement de l'agent. Interchangeable via le port `LlmProvider` |
| **Modèle** (démo) | Claude | Modèle utilisé par Claude Desktop |
| **Modèle** (embeddings) | Modèle multilingue (multilingual-e5-small), exécuté localement | Transforme les textes en vecteurs pour l'indexation et la recherche |
| **Serveur MCP** | `course-materials` | Expose les outils `search_course_materials`, `list_course_materials`, `get_course_material`, `get_competencies` et les ressources `material://`, `competencies://`, `template://` |
| **Données** | ChromaDB | Base vectorielle : collections `course_materials` (supports), `teaching_methods` (fiches méthode) et `reference_documents` (PDF importés) |
| **Données** | SQLite | Référentiel de compétences, formateurs, profils de groupe, paramètres par défaut, générations, versions des supports, documents importés |
| **Données** (source) | Fichiers JSON au format du canevas | Données fictives : supports, fiches méthode, profils, jeu d'évaluation |
| **Outils annexes** | Générateur de données, pipeline d'indexation | Production des données fictives, indexation des supports et des PDF importés |

## Échanges

| De | Vers | Protocole | Contenu |
|---|---|---|---|
| Front Angular | API NestJS | HTTP REST (JSON, envoi de fichier pour l'import) | Demandes, profils, préférences, supports, PDF importés, générations, validation, état des chapitres, questions libres |
| API NestJS | Claude (Anthropic) | HTTPS (API Anthropic, via le SDK officiel) | Prompts, schémas JSON attendus, définitions d'outils (agent), extraits encadrés de supports, de fiches méthode et de PDF importés |
| API NestJS (client MCP) | Serveur MCP `course-materials` | MCP — JSON-RPC sur Streamable HTTP | Appels d'outils (recherche, liste, contenu des supports, référentiel), lecture de ressources |
| Claude Desktop (client MCP) | Serveur MCP `course-materials` | MCP — JSON-RPC sur stdio | Appels d'outils, lecture de ressources |
| Claude Desktop | Claude (Anthropic) | HTTPS | Question du formateur + extraits de supports renvoyés par le serveur MCP |
| Serveur MCP et API NestJS | ChromaDB | HTTP (client JS ChromaDB) | Indexation des morceaux, recherche vectorielle avec filtres |
| Serveur MCP et API NestJS | SQLite | Accès fichier (Prisma) | Lecture et écriture des données structurées |
| Serveur MCP et API NestJS | Modèle d'embeddings | Appel local en processus (Transformers.js) | Texte → vecteur |
| Pipeline d'indexation | Fichiers JSON du canevas → ChromaDB et SQLite | Lecture de fichiers, client ChromaDB, Prisma | Validation (Zod), découpage, vecteurs, métadonnées, versions |
| API NestJS (import) | unpdf → ChromaDB et SQLite | Appel local en processus | PDF en mémoire → texte par page → nettoyage → découpage → vecteurs ; le fichier n'est pas conservé |
| Générateur de données | Claude (Anthropic) | HTTPS (via le SDK officiel) | Génération de données fictives en sortie structurée, selon le canevas |

**Ce qui sort de l'infrastructure :** uniquement les extraits de supports nécessaires à la demande, envoyés au modèle (Claude via l'API Anthropic pour l'app, et via Claude Desktop pour la démo). Les embeddings sont calculés localement et la base complète n'est jamais transmise.

## Éléments développés

| Élément | Contenu |
|---|---|
| Interface Angular | Écrans : sélection du formateur, profil et préférences, profil de groupe (persona, saisie), demande de génération (méthode, plan, support de cours), sommaire et chapitres d'un support, question libre, aperçu, validation et impression, liste des supports, import des PDF |
| API NestJS | Modules `course-materials`, `competencies`, `learner-groups`, `trainers`, `teaching-assistant` (et `export` en V2) ; API REST |
| Routage et workflows | Un workflow de génération pour les trois types : boucle évaluateur-optimiseur, validation du formateur ; file d'attente des chapitres d'un support |
| Agent | Boucle d'outils pour les questions libres, avec nombre d'étapes limité |
| Outils internes | `get_trainer_profile`, `get_group_profile`, `detect_prerequisite_gaps`, `search_teaching_methods`, `search_reference_documents`, `get_default_settings`, `validate_generation` |
| Validation des générations | Règles déterministes par type (plan : durées, blocs de théorie, alternance, pauses, position du récap ; méthode : exclusion, durée, matière ; exercices : niveaux, bonus ; support : sommaire, pages, sources par section), vérification des sources, tests unitaires |
| Import des PDF | Contrôles, extraction, nettoyage, signalement, empreinte, découpage hors canevas, indexation |
| Serveur MCP `course-materials` | Outils et ressources, transports stdio et Streamable HTTP |
| Pipeline d'indexation | Découpage, embeddings, métadonnées, gestion des versions (remplacement des anciens morceaux) ; découpage hors canevas des PDF |
| Canevas | Schémas Zod : support (canevas `1.1`), fiche méthode, profil de groupe, profil formateur, propositions (méthode, plan, sommaire et chapitre d'un support), exercice |
| Données fictives | Générateur et jeu de données : supports Dev et Réseaux, référentiel, profils, fiches méthode |
| Jeu d'évaluation du RAG | Questions, passages attendus, script de mesure (avec / sans RAG) |
| Ports et adaptateurs | `LlmProvider`, `VectorStore`, `DocumentExtractor`, `IdentityProvider`, `CourseMaterialSearch` (`GroupProfileSource` et `DocumentExporter` en V2) |

## Éléments réutilisés

| Élément | Type | Usage |
|---|---|---|
| API Anthropic (Claude) | Service | Modèle de langage de l'application (clé API payante) |
| Claude Desktop (et Claude) | Outil | Hôte, client MCP et modèle pour la démonstration |
| Modèle multilingual-e5-small | Modèle open source | Embeddings locaux |
| ChromaDB | Service (conteneur Docker) | Base vectorielle |
| SQLite | Bibliothèque / moteur | Base relationnelle |
| Angular | Framework | Interface |
| NestJS 12 | Framework | API ([ADR-0008](adr/0008-socle-nestjs.md)) |
| SDK officiel Anthropic (`@anthropic-ai/sdk`) | Bibliothèque | Appels au modèle, sorties structurées, tool runner (outils définis avec Zod), streaming, cache de prompt |
| SDK MCP officiel TypeScript | Bibliothèque | Serveur et client MCP |
| Transformers.js | Bibliothèque | Exécution locale du modèle d'embeddings |
| Prisma | Bibliothèque (ORM) | Accès à SQLite, migrations |
| Zod | Bibliothèque | Schémas du canevas, validation |
| unpdf (PDF.js de Mozilla) | Bibliothèque | Extraction du texte des PDF importés ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) |
| Docker / Docker Compose | Outil | Lancement de ChromaDB et des services |
| Claude Code | Outil | Développement assisté (hors produit) |

## Schéma de la V1

```mermaid
flowchart LR
    subgraph IF [Interfaces]
        UI[Front Angular]
        CDUI[Claude Desktop<br/>démo]
    end

    subgraph HOST [Hôte : API NestJS]
        ROUTE[Routage]
        WF[Workflow de génération<br/>méthode, plan,<br/>support de cours]
        AG[Agent<br/>question libre]
        TOOLS[Outils internes<br/>profils, écarts, PDF importés,<br/>validation]
        QUEUE[File d'attente<br/>chapitres d'un support]
        MCPC[Client MCP]
        ROUTE --> WF
        ROUTE --> AG
        WF --> TOOLS
        AG --> TOOLS
        WF --> MCPC
        AG --> MCPC
        QUEUE --> WF
    end

    subgraph MCPS [Serveur MCP]
        SRV[course-materials<br/>outils + ressources]
    end

    subgraph DATA [Données - locales]
        EMB[Embeddings<br/>locaux]
        CHROMA[(ChromaDB<br/>course_materials<br/>teaching_methods<br/>reference_documents)]
        SQL[(SQLite<br/>référentiel, formateurs,<br/>groupes, générations, versions)]
        JSON[/Fichiers JSON<br/>canevas fictif/]
        IDX[Pipeline<br/>d'indexation]
    end

    subgraph MODEL [Modèles - externes]
        GEM[API Anthropic<br/>Claude, SDK officiel]
        CLA[Claude<br/>Anthropic]
    end

    UI -- REST --> ROUTE
    WF -- HTTPS --> GEM
    AG -- HTTPS --> GEM
    MCPC -- MCP Streamable HTTP --> SRV
    CDUI -- MCP stdio --> SRV
    CDUI -. HTTPS .-> CLA
    SRV --> CHROMA
    SRV --> SQL
    SRV --> EMB
    TOOLS --> SQL
    TOOLS --> CHROMA
    JSON --> IDX
    IDX --> EMB
    IDX --> CHROMA
    IDX --> SQL
```

---

# Règles

**Principe de placement :**
- Les **règles métier** vivent dans le domaine : testables sans base, sans LLM et sans NestJS.
- Les **règles de sécurité** vivent aux frontières : là où les données entrent (front, API, MCP, import) et là où elles sortent (prompts, journaux, PDF).
- Les **règles de préservation des données** sont à la fois dans le domaine (minimisation) et dans des tâches automatiques (purge), pour ne pas dépendre de la vigilance de quelqu'un.

## Règles de sécurité

### OWASP Top 10 (applications web, édition 2021)

> Une édition 2025 existe, avec des catégories proches, réorganisées.

| Catégorie OWASP | Règle | Où la placer | Version |
|---|---|---|---|
| **A01 Contrôle d'accès défaillant** | Un formateur n'accède qu'à ses groupes et ses plans. L'aisance par méthode n'est visible que par son propriétaire | API : *guard* NestJS + filtre par `trainerId` dans chaque requête. V3 : Row-Level Security PostgreSQL | V1 (filtre), V3 (base) |
| **A02 Défaillances cryptographiques** | HTTPS partout ; clés d'API jamais dans le code ni dans le front | Config : variables d'environnement (`ConfigModule`), `.env` hors Git | V1 |
| **A03 Injection** | Requêtes paramétrées uniquement ; validation de toutes les entrées | API : Prisma (requêtes paramétrées), *pipes* de validation Zod sur chaque route | V1 |
| **A04 Conception non sécurisée** | Moindre privilège : l'agent et le serveur MCP n'ont que des outils de lecture | Domaine et serveur MCP : aucun outil d'écriture exposé | V1 |
| **A05 Mauvaise configuration** | En-têtes de sécurité, CORS restreint au front, pas de messages d'erreur détaillés en production | API : Helmet, CORS NestJS, *exception filter* global | V1 |
| **A06 Composants vulnérables** | Dépendances à jour et auditées | CI / projet : `npm audit`, Dependabot, versions figées (lockfile) | V1 |
| **A07 Authentification défaillante** | Pas de mots de passe maison : SSO OIDC | API : `IdentityProvider` (simulé en V1 par un cookie de session signé, [ADR-0009](adr/0009-identite-simulee-cookie-signe.md)), fournisseur OIDC en V3 | V3 |
| **A08 Intégrité des données et du logiciel** | Les supports importés sont validés contre le canevas avant indexation ; un PDF importé est vérifié (signature, taille, pages, chiffrement) avant extraction | Pipeline d'indexation : validation Zod, versionnage ; import des PDF : `DocumentExtractor` ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) | V1 |
| **A09 Journalisation et surveillance** | Journaliser les actions sensibles (import, suppression), sans prompts ni données de profil | API : *interceptor* de journalisation avec masquage | V1 |
| **A10 SSRF** | Le serveur n'appelle aucune URL fournie par l'utilisateur | V1 : impression dans le navigateur, aucun rendu côté serveur ; V2 : import par URL limité à une liste de domaines, `DocumentExporter` vers l'hôte fixe de son service | V1, V2 |

### OWASP Top 10 pour les applications LLM (édition 2025)

| Risque | Règle | Où la placer | Version |
|---|---|---|---|
| **LLM01 Injection de prompt** | Tout texte qui ne vient pas du formateur (supports, fiches méthode, PDF importés) est une donnée, jamais une instruction (injection indirecte) | Import des PDF et indexation des supports et fiches : caractères invisibles retirés, formules suspectes signalées. Garde-fous écrits une fois dans `packages/untrusted-content`. Prompts du workflow et de l'agent (résumés des chapitres précédents compris) : extraits encadrés par `<document>`, balises échappées ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) | V1 |
| **LLM02 Divulgation d'informations sensibles** | Seuls les extraits nécessaires et le profil agrégé sont envoyés, sans nom ni e-mail | Workflow : construction du prompt ; données minimales | V1 |
| **LLM04 Empoisonnement des données** | Seuls des supports validés par un humain sont indexés | Pipeline d'indexation : étape de validation (import libre en V2) | V1 / V2 |
| **LLM05 Mauvaise gestion des sorties** | Sortie du LLM validée par un schéma, affichée comme du texte, jamais comme du HTML | API : Zod sur la sortie ; aperçu construit par le code à partir du JSON, texte échappé, aussi à l'impression. Front : interpolation Angular (échappement automatique), jamais `bypassSecurityTrust` | V1 |
| **LLM06 Autonomie excessive** | L'agent n'a que des outils de lecture, un nombre d'étapes limité, et ne déclenche aucune action | Module `teaching-assistant` : liste d'outils fermée, `maxSteps` | V1 |
| **LLM07 Fuite du prompt système** | Aucun secret ni règle sensible dans le prompt système | Prompts : revue de leur contenu | V1 |
| **LLM08 Faiblesses des vecteurs et embeddings** | Recherche filtrée par formation, puis par organisation en V3 | ChromaDB : filtres de métadonnées appliqués côté serveur, jamais fournis par le client | V1 / V3 |
| **LLM09 Désinformation** | Sources toujours citées et vérifiées, validation par le formateur, corrigés cochés un à un | Toute génération : champ `sources` obligatoire, source inconnue = violation corrigée dans la boucle ; chaque section d'un support cite une page ; corrigés d'exercices « à vérifier » ; pas de juge en V1 ; interface : validation humaine ([ADR-0006](adr/0006-parcours-generation.md)) | V1 |
| **LLM10 Consommation non bornée** | Limite de requêtes par utilisateur, nombre maximal de tokens, 3 corrections au maximum, cache, PDF limités en taille et en pages ; support de cours : 12 chapitres au plus, un chapitre à la fois, délai de 3 min, un seul support en file par formateur | API : quota par formateur et plafond global dans `GenerationLock` ([ADR-0014](adr/0014-quota-generations-par-formateur.md)), `max_tokens`, plafond de dépense dans la console Anthropic, `cache_key`, file d'attente ([ADR-0010](adr/0010-generation-support-de-cours.md)) | V1 |

**Serveur MCP :** en V1, le transport HTTP n'écoute que sur `localhost` ou exige un jeton ; les paramètres des outils sont validés par Zod ; tous les outils sont en lecture seule.

## Règles métier

| Règle | Où la placer | Version |
|---|---|---|
| La théorie totale d'un plan est égale à la durée demandée | Domaine : `LessonPlan` (validation) | V1 |
| Le fil conducteur est rappelé au moins une fois par journée | Domaine : `LessonPlan` (validation de `storyline.hooks`) | V1 |
| Aucun bloc de théorie ne dépasse la durée maximale | Domaine : `LessonPlan` | V1 |
| Théorie et pratique alternent ; une pause toutes les X minutes | Domaine : `LessonPlan` | V1 |
| Le récap est placé après toutes les notions qu'il couvre | Domaine : `LessonPlan` | V1 |
| Les activités imposées sont toutes présentes | Domaine : `LessonPlan` | V1 |
| Une journée ne dépasse pas la durée configurée | Domaine : `LessonPlan` | V1 |
| Hiérarchie des paramètres : défauts < préférences du formateur < demande | Application : construction de `LessonPlanSettings` | V1 |
| 3 tentatives de correction au maximum, pour toute génération ; au-delà, génération affichée avec ses erreurs | Application : workflow de génération | V1 |
| Une génération cite uniquement des sources fournies au LLM | Domaine : `validate_generation` (`UNKNOWN_SOURCE`) | V1 |
| Une fiche méthode autonome contient la matière, respecte la durée et n'utilise pas de méthode exclue | Domaine : règles de `TEACHING_METHOD` | V1 |
| Sommaire d'un support : jours et chapitres numérotés sans trou, 12 chapitres au plus, compétences du référentiel, pages existantes ; chaque section d'un chapitre cite une source | Domaine : règles de `COURSE_MATERIAL` ([ADR-0010](adr/0010-generation-support-de-cours.md)) | V1 |
| Le sommaire n'est plus modifiable dès qu'un chapitre existe ; un support ne se valide qu'avec tous ses chapitres relus ; un profil modifié bloque la génération des chapitres (`GROUP_PROFILE_CHANGED`) | Application : cas d'usage du support | V1 |
| Un exercice par niveau présent dans le groupe (de 0 à 3 sans profil), plus un bonus ; corrigés « à vérifier » posés par le code | Domaine : `checkExerciseCoverage` (fiche méthode si `withExercises`, chapitres d'un support) | V1 |
| Une génération validée n'est plus modifiable | Application + base (trigger) | V1 |
| Une méthode exclue par le formateur n'est jamais proposée | Application : filtre avant génération + vérification après | V1 |
| Une méthode « à découvrir » est proposée en version guidée | Application : construction du prompt | V1 |
| Un écart de prérequis est signalé dès qu'au moins un apprenant n'a pas le niveau requis (niveau 2, [ADR-0011](adr/0011-detection-ecarts-prerequis.md)) ; les niveaux inconnus sont comptés à part | Domaine : `PrerequisiteGap` | V1 |
| Chaque bloc de théorie d'un plan cite au moins une section des supports fournis, avec sa version ([ADR-0012](adr/0012-plan-de-cours-sources-et-demande.md)) | Domaine : `LessonPlan` (sources obligatoires) | V1 |
| Un plan construit sur une ancienne version de support est signalé | Application : comparaison de versions | V1 |
| Une génération construite sur une ancienne version du profil de groupe est signalée | Domaine : `GroupProfile.version`, stockée dans `Generation` | V1 |
| Le RAG n'utilise que la version courante d'un support | Pipeline d'indexation : remplacement des anciens morceaux | V1 |
| Priorité des sources du profil : formateur > test > questionnaire | Domaine : `GroupProfile` (fusion) | V2 (une seule source en V1) |
| Une activité de groupe ne porte jamais sur une personne | Application : module `group-activities` | V2 |

## Règles de préservation des données

| Règle | Où la placer | Version |
|---|---|---|
| Valeurs fermées, pas de texte libre dans les profils | Domaine + API : schémas Zod (énumérations) ; front : listes de choix | V1 |
| Une minorité de moins de 2 personnes est regroupée dans « autres » (secteurs) ou omise (soft skills) ; pas de seuil sur les niveaux ni les tranches, qui sont la dispersion du groupe | Schéma `GroupProfile` (vérification) + formulaire ou service (regroupement) | V1 |
| Un groupe compte au moins 5 apprenants : en dessous, un profil « agrégé » décrit des individus | Schéma `GroupProfile` | V1 |
| Identifiants de groupe et de formateur générés par le serveur (UUID), jamais saisis | Schémas + API | V1 |
| Vues en liste blanche : le prompt ne reçoit ni identifiant ni nom ; le responsable ne voit ni l'aisance ni les exclusions de méthode | Schémas (`toGroupPromptContext`, `toTrainerPromptContext`, `toTrainerSummary`) | V1 |
| Expérience exprimée en tranches | Domaine : `GroupProfile` | V1 |
| Aucun nom ni e-mail dans les prompts | Application : construction du prompt | V1 |
| Prompts non conservés dans les journaux | API : *interceptor* de journalisation | V1 |
| Profil de groupe conservé jusqu'à la fin de la session + 3 mois | Purge au démarrage de l'API puis toutes les heures, sans dépendance (`LearnerGroupsService.deleteExpired`), basée sur `end_date` ; fin de session bornée à la création (aujourd'hui à + 18 mois) ; `PRAGMA secure_delete` pour que rien ne reste dans le fichier | V1 |
| À la purge d'un groupe, le lien `group_id` des plans est mis à vide | Même tâche de purge, dans une transaction | V1 |
| Profil formateur supprimé sur demande, avec ses plans supprimés | API : route « supprimer mon profil » ; transaction | V1 |
| Profil formateur purgé après 12 mois d'inactivité | Tâche planifiée | V3 |
| Intégrité référentielle activée | Base : `PRAGMA foreign_keys = ON` | V1 |
| Supports versionnés, jamais écrasés | Base : `MATERIAL_VERSIONS` ; pipeline d'indexation | V1 |
| Fichiers d'import (questionnaire, test) supprimés dès l'agrégation | Module `learner-groups` : traitement en mémoire, rien d'écrit sur disque | V2 |
| Import du questionnaire : seules les colonnes des questions connues sont lues | Module `learner-groups` : adaptateur d'import | V2 |
| PDF importé traité en mémoire, jamais écrit sur disque ni journalisé | Module `course-materials` : import ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) | V1 |
| Filtre des prénoms dans les retours d'expérience | API : validation avant enregistrement | Bonus |
| Sauvegardes chiffrées de la base | Infrastructure : sauvegarde de PostgreSQL | V3 |
| Données chiffrées sur disque, et cloisonnement par organisation | Infrastructure + PostgreSQL (Row-Level Security) | V3 |

## Placement dans l'architecture

```
Front Angular         → échappement des sorties, listes de choix fermées
API NestJS            → guards (accès), pipes Zod (entrées), Helmet/CORS,
                        GenerationLock (verrou et quota, ADR-0014), interceptor (journaux masqués),
                        exception filter (erreurs), tâches de purge
Application           → workflow de génération, file d'attente, agent (outils en lecture, maxSteps),
                        construction des prompts (données minimales, extraits encadrés)
Domaine               → règles métier : Generation (par type), LessonPlan, GroupProfile, PrerequisiteGap
Serveur MCP           → lecture seule, Zod sur les paramètres, localhost ou jeton
Pipeline d'indexation → validation du canevas, versionnage, remplacement des morceaux
Import des PDF        → signature, taille, pages, texte seul, caractères invisibles, signalement
Impression            → génération validée seulement ; rendu construit à partir du JSON, texte échappé
Base SQLite           → clés étrangères, contraintes, index
Config / CI           → secrets en variables d'environnement, npm audit, lockfile
```

---

# Technologie

> Les versions indiquées sont des versions de référence (majeures). Elles seront figées via le lockfile au démarrage du développement.

| Composant | Technologie | Justification | Version |
|---|---|---|---|
| Front | Angular + TypeScript | Compétence existante, framework structuré, typage partagé avec le back | Angular 20+ |
| Back | NestJS (Node.js) | Architecture modulaire proche d'Angular, TypeScript de bout en bout | NestJS 11, Node.js 24 LTS |
| Langage | TypeScript | Un seul langage pour front, back et serveur MCP ; SDK MCP de référence en TS | 5.x |
| Workflows, agent / SDK LLM | SDK officiel Anthropic (`@anthropic-ai/sdk`) | SDK de référence pour Claude : sorties structurées pour les workflows, tool runner avec outils Zod pour l'agent, streaming, cache de prompt. Le fournisseur reste remplaçable grâce au port `LlmProvider` (second adaptateur en V3 si le fournisseur sous contrat n'est pas Anthropic) | À figer |
| LLM | Claude, via l'API Anthropic (clé API payante) | Raisonnement fiable pour les plans sous contraintes, function calling et sorties structurées. Modèle choisi après tests, Opus 5.5 au maximum ; données fictives en V1 | `claude-haiku-5-5`, `claude-sonnet-5-5` ou `claude-opus-5-5` |
| Embeddings | Modèle multilingue (multilingual-e5-small, quantifié 8 bits) via Transformers.js | Calcul local (aucun support envoyé pour l'indexation), adapté au français ; modèle téléchargé une fois à un commit figé, puis hors ligne | Transformers.js 4.x |
| Base vectorielle | ChromaDB | Recherche sémantique avec filtres sur métadonnées, simple à déployer (Docker), vue en formation | 1.x |
| Données structurées (V1) | SQLite + ORM (Prisma) | Données fortement reliées (voir ci-dessous) ; requêtes exactes impossibles de façon fiable en recherche vectorielle ; un simple fichier, aucun serveur à gérer | SQLite 3 |
| Données structurées (V3) | PostgreSQL + Prisma | Écritures concurrentes (multi-utilisateur) ; Row-Level Security pour le cloisonnement par organisation ; migration depuis SQLite facilitée par l'ORM | À définir |
| Protocole d'outils partagés | MCP — SDK officiel TypeScript | Supports réutilisables par plusieurs clients (app, Claude Desktop) ; branchement futur à d'autres sources sans modifier l'application | SDK 2.x (`@modelcontextprotocol/server` et `/client`), voir [ADR-0002](adr/0002-version-sdk-mcp.md) |
| Canevas / validation | Zod | Un seul schéma pour valider les données, guider les sorties structurées du LLM et typer les outils MCP | 4.x |
| Impression | Aucune en V1 ([ADR-0006, révision](adr/0006-parcours-generation.md#révision-du-2026-12-14)) : aperçu en onglets | Export en bonus, ou vers Drive, OneDrive ou PPTX en V2 par le port `DocumentExporter` | — |
| Extraction des PDF | unpdf (PDF.js de Mozilla), derrière le port `DocumentExtractor` | Texte page par page, aucune dépendance native ([ADR-0005](adr/0005-ingestion-documents-pdf.md)) | 2.x |
| Conteneurs | Docker / Docker Compose | Lancement reproductible de ChromaDB et des services | — |
| Authentification (V3) | OpenID Connect via un fournisseur d'identité (Keycloak ou Microsoft Entra ID) | Ne pas développer soi-même la gestion des mots de passe ; gère les formateurs externes et plusieurs organisations | À définir |
| Client MCP de démo | Claude Desktop | Démontre la réutilisation du serveur MCP (et un comportement d'agent), couvert par l'abonnement Claude | — |
| Outil de développement | Claude Code | Développement assisté par IA, cohérent avec la formation | — |

### Pourquoi une base relationnelle (et pas MongoDB)

**Principe : chaque type de donnée va dans l'outil fait pour lui.** Les relations vont en base relationnelle, le texte à rechercher par le sens dans ChromaDB, les structures imbriquées (plan de cours) dans une colonne JSON.

Les données de l'application sont fortement reliées :

```
Formation ──< Compétence ──< Prérequis (compétence → compétence)
Support (version) ── vise / suppose ──> Compétences
Profil de groupe ── niveau par ──> Compétence
Plan de cours ── utilise ──> Support (version précise)
Formateur ── appartient à ──> Organisation
```

| Critère | Base relationnelle | MongoDB |
|---|---|---|
| Requêtes croisées (ex. écarts de prérequis : support × compétences × profil de groupe) | Jointures naturelles et fiables | Duplication des données ou enchaînement de `$lookup` |
| Intégrité référentielle | Garantie par la base (clés étrangères) | À gérer dans le code |
| Plan de cours (JSON imbriqué) | Colonne JSON | Natif |
| Évolution du canevas | Contenu dans ChromaDB, métadonnées stables, structure validée par Zod | Schéma souple |
| Supports de structures variées (V2) | Normalisés selon le canevas à l'ingestion | Schéma souple |
| Cloisonnement par organisation (V3) | Row-Level Security (PostgreSQL) | À gérer dans le code |

MongoDB serait pertinent pour des documents indépendants, peu reliés et de structure très variable, ce qui n'est pas le cas ici.

> **En une phrase :** les données sont structurées et fortement reliées, une base relationnelle garantit leur cohérence ; SQLite en V1 pour la simplicité, PostgreSQL en V3 pour le multi-utilisateur et le cloisonnement.

---

# Hypothèses

**Public et usage**

1. **Groupe à bagage dominant** : on considère qu'un groupe partage un bagage principal (ex. tous issus du développement, ou tous de la comptabilité). Les minorités sont signalées, mais un seul cours est produit.
2. **Pas d'adaptation individuelle** : un formateur ne peut pas produire plusieurs versions d'un même cours. L'aide individuelle (réponse dans le langage d'un apprenant) est hors périmètre, d'autant que le public est peu actif (< 10 %).
3. **Public passif** : la participation habituelle est une donnée d'entrée. Les méthodes proposées doivent provoquer l'engagement.
4. **Adaptation au formateur** : les suggestions tiennent compte de l'aisance du formateur avec chaque méthode (version guidée pour une première pratique), pas seulement du profil du groupe. Cette aisance est visible uniquement par le formateur, pour qu'elle ne serve pas à l'évaluer.
5. **Validation humaine systématique** : le formateur reste responsable de tout contenu utilisé en classe. Rien n'est figé sans sa validation ; les corrigés d'exercices sont marqués « à vérifier » jusque-là.
6. **Hors sélection des candidats** : l'outil n'intervient ni dans l'admission ni dans l'évaluation des apprenants (catégorie « haut risque » de l'AI Act). Les activités de groupe (V2) s'appuient sur des soft skills agrégées et proposent des activités pour le groupe, jamais une évaluation des personnes.

**Données**

7. **Données fictives en V1** : tous les supports, profils et résultats sont générés selon un canevas fixe et défini par le porteur du projet.
8. **Test d'entrée non garanti** : le test n'est pas obligatoire et son outil n'appartient pas à Technobel, qui peut au mieux en obtenir le résultat. Le formateur décrit son groupe lui-même, à partir d'un persona ; le questionnaire apprenant, le questionnaire commanditaire et les résultats d'un test technique (V2) sont des enrichissements optionnels. Le profil lui-même est optionnel : sans lui, la proposition est standard ([ADR-0003](adr/0003-sources-profil-groupe.md)).
9. **Données minimales** : seuls le secteur, la durée d'expérience, les hard skills et les soft skills auto-déclarées sont collectés, quelle que soit la source. Les soft skills, auto-déclarées, restent indicatives.
10. **Pas de CV** : l'extraction des CV, prévue à l'origine, est abandonnée ([ADR-0003](adr/0003-sources-profil-groupe.md)). Les entretiens ont montré qu'elle n'apportait rien d'utile et qu'elle imposait un changement de finalité (recrutement → pédagogie) que Technobel ne pratique pas. Le questionnaire apprenant (V2), collecté pour la pédagogie, la remplace.
11. **Données agrégées** : seuls des profils de groupe sont stockés, aucun profil nominatif d'apprenant. Les valeurs sont fermées (pas de texte libre), l'expérience est exprimée en tranches, une minorité de moins de 2 personnes est regroupée dans « autres » (secteurs) ou omise (soft skills), et un groupe compte au moins 5 apprenants, pour éviter de reconnaître quelqu'un. Les niveaux par compétence et les tranches d'expérience n'ont pas de seuil : ils sont la dispersion du groupe, cœur de l'outil, et seules des marges sont stockées (aucun croisement secteur × expérience × niveau).
11 bis. **Durées de conservation** : profil de groupe le temps de la session + 3 mois ; fichiers d'import (questionnaire, test, V2) supprimés dès l'agrégation ; profil formateur supprimé après 12 mois d'inactivité ou sur demande. Les prompts ne sont pas conservés dans les journaux.
12. **Priorité des sources du profil de groupe** : saisie du formateur > résultat de test > questionnaire apprenant. Le formateur a toujours le dernier mot.
13. **Propriété des supports** : les supports des formateurs externes appartiennent à leur société. Chaque support a un propriétaire et l'accès est cloisonné par organisation (V3). L'indexation suppose l'accord du propriétaire.
14. **Supports textuels** : les schémas et images ne sont pas exploités en V1 (limite notable pour la formation Réseaux). Un PDF scanné, sans texte, est refusé (pas d'OCR).
14 bis. **Documents officiels importés** : le formateur importe des documentations dont la licence permet la reformulation ; il en reste responsable ([ADR-0005](adr/0005-ingestion-documents-pdf.md)).

**Technique**

15. **LLM externe en V1** : Claude via l'API payante d'Anthropic. Les données étant fictives, un fournisseur externe est acceptable ; pour les données réelles, ses conditions (conservation, lieu de traitement, accord de sous-traitance) sont à vérifier. Le modèle est choisi après tests, Opus 5.5 au maximum. **Pas de LLM local**, à aucune version : écarté après les entretiens (voir [ADR-0001](adr/0001-choix-sdk-llm.md)).
16. **Workflow par défaut, agent pour les questions ouvertes** : les fonctionnalités principales suivent un chemin fixe ; l'agent est réservé aux questions libres. La boucle de correction est limitée à 3 tentatives pour toute génération (et pour chaque chapitre d'un support), le nombre d'étapes de l'agent est limité. Pas de juge LLM en V1.
17. **Paramètres optionnels** : en l'absence de paramètres dans la demande, les préférences du formateur s'appliquent, puis les valeurs par défaut de Technobel. Les valeurs appliquées sont affichées.
18. **Connexion simulée en V1** : le formateur est sélectionné dans une liste de formateurs fictifs, sans mot de passe ni gestion des rôles. Le modèle de données (`Trainer`) est prêt pour une vraie authentification (SSO) en V3.
19. **Coût de l'API** : facturation au token, de l'ordre de 10 centimes par plan avec Opus 5.5 (estimation à mesurer). Plafond de dépense dans la console Anthropic, cache des résultats et cache de prompt. Pour la démo en direct, prévoir un repli (plans en cache ou vidéo) en cas de limite de débit.
20. **Langue** : le code (noms, commentaires, API) est en anglais ; l'interface et les contenus pédagogiques sont en français.

---

# Versions

| Version | Données / confidentialité | Cas couverts | Fonctionnalités | Composants |
|---|---|---|---|---|
| **V1 — Projet de formation** | Fictives, au format du canevas ; PDF de documentations officielles. API Anthropic | CA1 à CA14, CA29 à CA31 | Workflow de génération commun : fiche méthode autonome (exercices par niveau en option), plan de cours paramétrable, support de cours à partir d'un PDF (sommaire, chapitres en file d'attente, relecture), avec validation et correction ; profil formateur et préférences (connexion simulée) ; adaptation à l'aisance du formateur ; profil de groupe optionnel, par persona et saisie à cocher, versionné ; détection des écarts de prérequis ; aperçu, validation du formateur et impression ; import de PDF ; supports au format du canevas chargés par l'indexeur ; serveur MCP utilisable depuis Claude Desktop ; agent pour les questions libres (P2) | Angular, NestJS, SDK Anthropic + Claude, ChromaDB, SQLite, serveur MCP `course-materials`, embeddings locaux, unpdf, générateur de données |
| **Bonus V1** (selon le temps) | Fictives | CA15 à CA17, CA27 (et CA11 si non réalisé) | Notation des suggestions ; retours d'expérience ; méthode en binômes adaptée à la dispersion du groupe ; personas personnalisés ; démo d'ingestion d'un support libre | Collection ChromaDB `feedback` |
| **V2** | Supports non confidentiels, formats libres. API | CA18, CA19, CA21, CA25, CA26, CA28, CA32 à CA34 | Export PPTX, Google Drive ou OneDrive (selon l'écosystème de Technobel et l'avis du DPO) ; support de cours à partir d'une URL ; import du questionnaire apprenant ; questionnaire commanditaire ; écran d'import des supports au format du canevas ; activités de groupe (teambuilding, ateliers de soft skills) pour les coachs et responsables de groupe ; import des résultats d'un test technique (s'il existe) ; questionnaire apprenant modifiable ; ingestion PDF / PPTX / DOCX avec normalisation par structuration (texte original conservé), validation humaine et champs « à compléter » ; historique des plans du formateur ; retouche de l'aperçu avec revalidation | Port `DocumentExporter` et ses adaptateurs (PPTX, Drive, OneDrive), port `GroupProfileSource`, extracteur d'URL, extracteurs de documents, source `assessments` (CSV, idéalement déjà agrégé), module `group-activities`, collection ChromaDB `group_activities`, profil fictif « coach » (connexion simulée) |
| **V3** | Supports confidentiels réels. API sous contrat | CA22 à CA24 | Routage du LLM selon le niveau de confidentialité ; multi-organisation (Technobel + sociétés des formateurs externes) avec cloisonnement des supports ; authentification réelle (SSO OpenID Connect) et rôles ; récupération des résultats de test si le prestataire le permet ; canevas co-construit avec Technobel (versionné) ; exploitation des schémas (LLM multimodal) | API professionnelle sous contrat, hébergée dans l'UE, PostgreSQL (migration depuis SQLite, Row-Level Security), fournisseur d'identité OIDC, module `organizations`, serveur MCP `assessments` si une source exploitable existe |
| **Versions ultérieures** | Selon le niveau de confidentialité | — | Offre du produit aux sociétés des formateurs externes | — |

### Niveaux de confidentialité (V3)

| Niveau | Solution LLM | Conditions et limites |
|---|---|---|
| Public | API standard | Aucune garantie de confidentialité |
| Interne | API professionnelle sous contrat (hébergement UE, pas d'entraînement sur les données, accord de sous-traitance RGPD) | Les données sortent, dans un cadre juridique maîtrisé ; coût au token |
| Confidentiel | Aucune (hors périmètre) | Un support qui ne peut sortir sous aucun contrat n'est pas indexé. Le LLM local a été écarté ([ADR-0001](adr/0001-choix-sdk-llm.md)) |

Le même niveau s'applique aux clients MCP : un client relié à un LLM externe (comme Claude Desktop) n'est utilisable que pour les niveaux que son fournisseur est autorisé à traiter.

### Points à valider avec Technobel

- Forme du résultat de test que Technobel peut obtenir du prestataire (score par compétence ou global, format).
- Existence d'un test d'entrée technique, et réutilisation de ses résultats à des fins pédagogiques (changement de finalité RGPD, information des candidats). Le CV n'est plus concerné ([ADR-0003](adr/0003-sources-profil-groupe.md)).
- Accord des sociétés des formateurs externes pour l'indexation de leurs supports.
- Règles pédagogiques par défaut du plan de cours.
- Rôles : qui peut ajouter ou mettre à jour un support.
- Fournisseur d'identité existant (Microsoft 365 / Entra ID ?) et accès des formateurs externes, qui n'ont pas de compte Technobel.
- Co-construction du canevas.
- Possibilité d'obtenir les résultats de test déjà agrégés par groupe.
- Validation par le DPO : finalités, durées de conservation, droit à l'effacement sur des données agrégées, inscription au registre des traitements, besoin éventuel d'une analyse d'impact (AIPD) pour la V3.
