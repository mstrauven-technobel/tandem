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
| Type de source d'un profil (formateur, test, questionnaire) | `GroupProfileSourceKind` |
| Raison d'exclusion d'une méthode | `MethodExclusionReason` |
| Fiche méthode | `TeachingMethod` |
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
| Génération enregistrée (fiche méthode, plan, capsule ou exercices, ADR-0006) | `Generation` |
| Type de génération (`TEACHING_METHOD`, `LESSON_PLAN`, `CAPSULE`, `EXERCISES`) | `GenerationKind` |
| Statut d'une génération (en attente, validée, rejetée) | `GenerationStatus` |
| Règle violée (résultat de la validation, toute génération) | `GenerationViolation` (remplace `LessonPlanViolation`) |
| Position d'une règle violée (jour, bloc, section, exercice ; entiers) | `ViolationLocation` |
| Erreur restante (règle violée enregistrée, sans message : `{ rule, location }`) | `RemainingError` |
| Source d'une génération : version de support / page d'un document importé | `GenerationMaterialSource` / `GenerationDocumentSource` |
| Avis du juge LLM (non bloquant) | `ReviewNote` |
| Capsule de cours | `Capsule` |
| Série d'exercices / exercice | `ExerciseSet` / `Exercise` |
| Statut d'un corrigé (à vérifier, vérifié) | `SolutionStatus` |
| Document de référence importé (PDF, ADR-0005) | `ReferenceDocument` |
| Morceau d'un document de référence, tel qu'indexé (ADR-0005) | `IndexedReferenceChunk` (identifiant : `referenceChunkId`, `{documentId}:p{page}#{index}`) |
| Question du jeu d'évaluation du RAG (avec sa section attendue) | `RagEvaluationCase` (le jeu : `data/rag-evaluation.json`) |
| Sortie d'export (port) | `DocumentExporter` |
| Rôle d'une compétence dans un support (visée ou prérequise) | `MaterialCompetencyKind` |
| Écart de prérequis | `PrerequisiteGap` |
| Organisation propriétaire | `Organization` |
| Formateur / préférences | `Trainer` / `TrainerPreferences` |
| Identité du formateur courant (session, ADR-0009) | `TrainerIdentity` (`{ trainerId, displayName }`) |
| Aisance par méthode | `MethodComfort` |
| Question libre | `OpenQuestion` |
