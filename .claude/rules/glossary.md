---
paths:
  - "apps/**"
  - "packages/**"
  - "tools/**"
---
# Glossaire (métier FR → code EN)

Utiliser ces noms partout (classes, schémas, tables, routes). Un terme absent : le proposer au dev et l'ajouter ici et dans le recap.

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
| Type de source d'un profil (formateur, test, questionnaire ; seul `TRAINER` en V1, ADR-0003 révisé) | `GroupProfileSourceKind` |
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
| Demande de plan (ce que le formateur envoie, ADR-0012) | `LessonPlanRequest` |
| Nombre de jours (d'un plan) | `dayCount` |
| Activité imposée (code d'une liste fermée, ADR-0012 révisé) | `ActivityCode` (dans les paramètres : `imposedActivities`) |
| Journée (de plan) | `LessonDay` |
| Fil conducteur | `Storyline` |
| Rappel du fil conducteur (dans une séquence) | `StorylineHook` |
| Notion (enseignée dans un bloc de théorie, revue dans un récap) | `notion` |
| Proposition de plan (sortie du LLM, avant validation) | `LessonPlanProposal` |
| Génération enregistrée (fiche méthode, plan ou support de cours, ADR-0006 révisé) | `Generation` |
| Type de génération (`TEACHING_METHOD`, `LESSON_PLAN`, `COURSE_MATERIAL`) | `GenerationKind` |
| Statut d'une génération (en attente, validée, rejetée) | `GenerationStatus` |
| Règle violée (résultat de la validation, toute génération) | `GenerationViolation` (remplace `LessonPlanViolation`) |
| Position d'une règle violée (jour, bloc, section, exercice ; entiers) | `ViolationLocation` |
| Erreur restante (règle violée enregistrée, sans message : `{ rule, location }`) | `RemainingError` |
| Source d'une génération : version de support / page d'un document importé | `GenerationMaterialSource` / `GenerationDocumentSource` |
| Avis du juge LLM (non bloquant ; aucun juge en V1, `review_notes` reste vide, ADR-0006 révisé) | `ReviewNote` |
| Exercice (fiche méthode ou chapitre d'un support généré ; niveau visé ou bonus) | `Exercise` (niveau : `targetLevel`, bonus : `bonus`) ; tel que proposé par le LLM, sans statut du corrigé : `ExerciseProposal` |
| Demande d'exercices dans une fiche méthode | `withExercises` |
| Diagramme (source Mermaid d'un énoncé, d'un corrigé ou d'une section, ADR-0016) | `diagram` (`statementDiagram`, `solutionDiagram`) ; son service de dessin : `DiagramRenderer` |
| Support de cours généré (sommaire, ADR-0010) | `CourseMaterialOutline` |
| Chapitre d'un support généré | `CourseMaterialChapter` |
| Statut d'un chapitre (non lancé, en file, en cours, échec, à relire, relu) | `ChapterStatus` (`NOT_STARTED`, `QUEUED`, `RUNNING`, `FAILED`, `TO_REVIEW`, `REVIEWED`) |
| Exemple fil rouge (d'un support généré) | `runningExample` |
| Origine d'un support (rédigé ou généré, canevas `1.1`) | `MaterialOrigin` (`AUTHORED`, `GENERATED`) |
| Statut d'un corrigé (à vérifier, vérifié) | `SolutionStatus` |
| Document de référence importé (PDF, ADR-0005). À l'écran : « Supports de cours », voulu (ADR-0017, D6) ; dans le code, toujours `ReferenceDocument`, jamais `CourseMaterial` | `ReferenceDocument` |
| Retrait d'un document importé (suppression **logique** : morceaux retirés de ChromaDB, ligne gardée avec `deleted_at`, réactivé par un réimport ; ADR-0005). À l'écran : « Retirer ». Dans le code, `delete` partout, le JSDoc dit si la suppression est logique ou physique (une seule suppression par module) | `delete` (cas d'usage : `DeleteReferenceDocument`) |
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

## Verbes (ADR-0015, ADR-0017)

Un même verbe pour une même opération, toujours suivi d'un nom du glossaire (`delete-reference-document.ts`, `deleteReferenceDocument`), jamais seul (`delete.ts`). Vaut pour tout le monorepo : le back, et dans le front les méthodes des `-api`, les fonctions des `-model` et les méthodes des composants. Le verbe d'un `-api` est celui du cas d'usage du back (`updateSolutionStatus` ↔ `update-solution-status.ts`) ; `list`, `get`, `create`, `delete` restent nus, le nom est porté par la classe. Les verbes des bibliothèques (`findMany`, `deleteMany`, `@Get`, `signal.set`, `HttpClient.get`, `MatDialog.open`) ne changent pas.

| Opération | Verbe | Règle |
|---|---|---|
| Lire un élément | `get` | Renvoie `null` si l'élément est absent, jamais `undefined` |
| Lire plusieurs éléments | `list` | Renvoie un tableau, éventuellement vide |
| Recherche par similarité | `search` | Résultats classés (RAG) |
| Créer | `create` | Cas d'usage complet, enregistrement compris |
| Modifier | `update` | Pas `edit` ni `set` |
| Supprimer | `delete` | Logique ou physique : la JSDoc le dit, avec l'ADR |
| Vérifier | `check` | Renvoie la liste des violations ou un refus, ou lève une erreur du domaine (`checkPdfFile`) ; pas `validate` |
| Actions métier | `generate` (appel au LLM avec correction), `build` (prompt, fonction pure), `import`, `index`, `approve` | Seulement ceux-là |
| Prédicat | `is…`, `has…`, ou un verbe à la 3e personne (`teaches`, `keepsLessonPlanFrame`) | Renvoie un booléen, sans effet de bord |
| Conversion | `to…`, `from…` | Fonction pure d'une forme vers une autre (`toTeachingMethodRequest`, `fromLearnerGroup`) |
| Session du formateur | `open`, `close`, `restore` | Réservés à `TrainerSession` (ADR-0017, D5) : ce que fait le formateur, pas `create` ni `delete` une session |

`verify` est réservé au métier (corrigé vérifié, `SolutionStatus`) : jamais comme verbe technique.
