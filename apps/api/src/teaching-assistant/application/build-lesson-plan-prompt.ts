// Builds the request of a lesson plan from what the code gathered (settings, group, sections).
// Pure: no search, no database, so every part of the prompt is tested here. It also returns the
// sources really given to the LLM: the validation checks the theory blocks against exactly that.
import {
  ACTIVITY_LABELS,
  type GenerationSource,
  type GroupDescription,
  type LessonPlanSettings,
} from '@tandem/schemas';
import { citable, materialChunkId, type MaterialExcerpt } from './citable-excerpt.js';
import { LESSON_PLAN_SYSTEM_PROMPT } from './prompts/lesson-plan.prompt.js';

export interface LessonPlanPromptInput {
  /** What the trainer wants to teach, in their words: the query of the search too. */
  notion: string;
  /** Completed: defaults < trainer preferences < request (ADR-0012). */
  settings: LessonPlanSettings;
  /** `toGroupPromptContext(profile)`, or `null` without a group: a standard plan (ADR-0003). */
  group: GroupDescription | null;
  /** The sections found by the search, in their current version. No imported document (ADR-0012). */
  materialExcerpts: readonly MaterialExcerpt[];
}

export interface LessonPlanPrompt {
  instructions: string;
  input: string;
  /** The only sources a theory block may cite (UNKNOWN_SOURCE). */
  providedSources: readonly GenerationSource[];
}

export function buildLessonPlanPrompt(request: LessonPlanPromptInput): LessonPlanPrompt {
  const providedSources = request.materialExcerpts.map(
    ({ materialId, version, sectionId }): GenerationSource => ({
      kind: 'MATERIAL',
      materialId,
      version,
      sectionId,
    }),
  );

  const input = [
    `# Demande\nNotion : ${request.notion}`,
    `# Paramètres\n${describeSettings(request.settings)}`,
    `# Groupe\n${describeGroup(request.group)}`,
    `# Extraits\n${request.materialExcerpts
      .map((excerpt, index) =>
        citable(providedSources[index]!, materialChunkId(excerpt), excerpt.content),
      )
      .join('\n\n')}`,
  ].join('\n\n');

  return { instructions: LESSON_PLAN_SYSTEM_PROMPT, input, providedSources };
}

/** Numbers and closed codes chosen by the trainer, labels written by the code: outside any frame. */
function describeSettings(settings: LessonPlanSettings): string {
  const activities =
    settings.imposedActivities.length === 0
      ? 'aucune'
      : settings.imposedActivities.map((code) => `${code} (${ACTIVITY_LABELS[code]})`).join(', ');
  return [
    `Nombre de jours : ${settings.dayCount}`,
    `Théorie totale : ${settings.theoryDurationMin} minutes`,
    `Durée maximale d'une journée : ${settings.dayLengthMin} minutes`,
    `Durée maximale d'un bloc de théorie : ${settings.maxTheoryBlockMin} minutes`,
    `Pause au plus tard toutes les ${settings.breakEveryMin} minutes`,
    `Activités imposées : ${activities}`,
  ].join('\n');
}

/** Closed values and counts only (ADR-0003): serialized as is, no framing needed. */
function describeGroup(group: GroupDescription | null): string {
  return group === null ? 'Aucun profil de groupe : plan standard.' : JSON.stringify(group);
}
