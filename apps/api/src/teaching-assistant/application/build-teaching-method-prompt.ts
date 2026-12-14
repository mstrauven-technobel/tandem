// Builds the request of a teaching method card from what the code gathered (profiles, gaps,
// cards, excerpts). Pure: no search, no database, so every rule of the prompt is tested here.
// It also returns what was really given to the LLM (method codes, sources): the validation checks
// the answer against exactly that, never against a second list built elsewhere.
import type {
  GenerationSource,
  GroupDescription,
  TeachingMethod,
  TrainerPromptContext,
  FoundSection,
} from '@tandem/schemas';
import { frameDocument } from '@tandem/untrusted-content';
import { requiredExerciseLevels } from '../domain/exercise-coverage.js';
import type { PrerequisiteGap } from '../domain/prerequisite-gap.js';
import type { TeachingMethodConstraints } from '../domain/teaching-method-proposal.js';
import { citable, materialChunkId } from './citable-excerpt.js';
import { TEACHING_METHOD_SYSTEM_PROMPT } from './prompts/teaching-method.prompt.js';

/** A chunk of an imported document found by the search (`ReferenceChunkSearchResult`). */
export interface DocumentExcerpt {
  documentId: string;
  page: number;
  content: string;
}

export interface TeachingMethodPromptInput {
  /** What the trainer wants to teach, in their words. */
  notion: string;
  durationMin: number;
  trainer: TrainerPromptContext;
  /** `toGroupPromptContext(profile)`, or `null` without a group: a standard card (ADR-0003). */
  group: GroupDescription | null;
  prerequisiteGaps: readonly PrerequisiteGap[];
  /** The cards found by the search; the excluded ones are dropped here. */
  methods: readonly TeachingMethod[];
  materialExcerpts: readonly FoundSection[];
  documentExcerpts: readonly DocumentExcerpt[];
  /** Only with `withExercises`: the competency the trainer chose for the exercises (n° 25). */
  exercises?: { competencyCode: string };
}

export interface TeachingMethodPrompt {
  instructions: string;
  input: string;
  constraints: TeachingMethodConstraints;
}

export function buildTeachingMethodPrompt(
  request: TeachingMethodPromptInput,
): TeachingMethodPrompt {
  const excludedMethodCodes = request.trainer.excludedMethods.map(
    (excluded) => excluded.methodCode,
  );
  // Filtered before the call, checked again after (recap, "Règles métier").
  const methods = request.methods.filter((method) => !excludedMethodCodes.includes(method.code));

  const materialSources = request.materialExcerpts.map((excerpt): GenerationSource => ({
    kind: 'MATERIAL',
    materialId: excerpt.materialId,
    version: excerpt.version,
    sectionId: excerpt.sectionId,
  }));
  const documentSources = request.documentExcerpts.map((excerpt): GenerationSource => ({
    kind: 'DOCUMENT',
    documentId: excerpt.documentId,
    page: excerpt.page,
  }));

  const groupCompetencies = request.group?.competencies;
  const input = [
    `# Demande\nNotion : ${request.notion}\nDurée de la séance : ${request.durationMin} minutes`,
    ...(request.exercises === undefined
      ? []
      : [describeExercises(request.exercises.competencyCode, groupCompetencies)]),
    `# Formateur\n${describeComfort(request.trainer, methods)}`,
    `# Groupe\n${describeGroup(request.group)}`,
    `# Écarts de prérequis\n${describeGaps(request.prerequisiteGaps)}`,
    `# Fiches méthode\n${methods.map((method) => frameDocument(method.code, JSON.stringify(method))).join('\n\n')}`,
    `# Extraits\n${[
      ...request.materialExcerpts.map((excerpt, index) =>
        citable(materialSources[index]!, materialChunkId(excerpt), excerpt.content),
      ),
      ...request.documentExcerpts.map((excerpt, index) =>
        citable(documentSources[index]!, `${excerpt.documentId}:p${excerpt.page}`, excerpt.content),
      ),
    ].join('\n\n')}`,
  ].join('\n\n');

  return {
    instructions: TEACHING_METHOD_SYSTEM_PROMPT,
    input,
    constraints: {
      providedMethodCodes: methods.map((method) => method.code),
      excludedMethodCodes,
      durationMin: request.durationMin,
      providedSources: [...materialSources, ...documentSources],
      ...(request.exercises !== undefined && {
        exercises: { competencyCode: request.exercises.competencyCode, groupCompetencies },
      }),
    },
  };
}

/**
 * The levels the validation will ask for, given ahead: the LLM gets them right the first time more
 * often than after a correction. The code comes from the trainer, checked against the framework.
 */
function describeExercises(
  competencyCode: string,
  groupCompetencies: GroupDescription['competencies'] | undefined,
): string {
  const levels = requiredExerciseLevels(competencyCode, groupCompetencies).join(', ');
  return `# Exercices\nSujet : la notion de la fiche\nCompétence : ${competencyCode}\nNiveaux à couvrir : ${levels}, et un exercice bonus`;
}

/** Only the methods given here: the comfort on another method tells the LLM nothing useful. */
function describeComfort(
  trainer: TrainerPromptContext,
  methods: readonly TeachingMethod[],
): string {
  const lines = methods.flatMap((method) => {
    const comfort = trainer.methodComfort.find((entry) => entry.methodCode === method.code);
    if (comfort === undefined) return [];
    return comfort.level === 'TO_DISCOVER'
      ? [`- ${method.code} : à découvrir, suivre la version guidée`]
      : [`- ${method.code} : à l'aise`];
  });
  return lines.length > 0 ? lines.join('\n') : 'Aisance non précisée pour ces méthodes.';
}

/** Closed values and counts only (ADR-0003): serialized as is, no framing needed. */
function describeGroup(group: GroupDescription | null): string {
  return group === null ? 'Aucun profil de groupe : proposition standard.' : JSON.stringify(group);
}

function describeGaps(gaps: readonly PrerequisiteGap[]): string {
  return gaps.length === 0 ? 'Aucun écart détecté.' : gaps.map(describeGap).join('\n');
}

/** An unknown level is said apart: neither a gap nor acquired (ADR-0011). */
function describeGap(gap: PrerequisiteGap): string {
  const unknown = `niveau inconnu pour ${gap.unknownCount} apprenant(s)`;
  if (gap.learnerCount === 0) return `- ${gap.competencyCode} : ${unknown}`;
  const lacking = `- ${gap.learnerCount} apprenant(s) n'ont pas le prérequis ${gap.competencyCode}`;
  return gap.unknownCount === 0 ? lacking : `${lacking} ; ${unknown}`;
}
