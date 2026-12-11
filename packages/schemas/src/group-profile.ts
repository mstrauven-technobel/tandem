// Group profile and personas (ADR-0003). Aggregated data only: counts per closed value,
// never a learner. Closed values only: free text would leak personal data ("Julie, ex-accountant").
import { z } from 'zod';
import {
  CompetencyCodeSchema,
  hasDuplicates,
  IdSchema,
  LowMediumHighSchema,
  SlugSchema,
  TextSchema,
  TrainingCodeSchema,
  uniqueArray,
} from './common.js';

export const SectorSchema = z.enum([
  'ADMINISTRATION',
  'ACCOUNTING_FINANCE',
  'COMMERCE_SALES',
  'HOSPITALITY',
  'EDUCATION',
  'HEALTH_CARE',
  'INDUSTRY_LOGISTICS',
  'CONSTRUCTION',
  'IT',
  'ARTS_MEDIA',
  'NO_EXPERIENCE',
  /** Also where minorities of fewer than 2 learners go, so that nobody can be recognized. */
  'OTHER',
]);
export type Sector = z.infer<typeof SectorSchema>;

/** Self-declared, so indicative only. */
export const SoftSkillSchema = z.enum([
  'ORAL_EXPRESSION',
  'WRITTEN_EXPRESSION',
  'ACTIVE_LISTENING',
  'ARGUMENTATION',
  'TEAMWORK',
  'KNOWLEDGE_SHARING',
  'CONFLICT_MANAGEMENT',
  'LEADERSHIP',
  'AUTONOMY',
  'ORGANIZATION',
  'RIGOR',
  'PROBLEM_SOLVING',
  'ANALYTICAL_THINKING',
  'CREATIVITY',
  'ADAPTABILITY',
  'CURIOSITY',
  'STRESS_MANAGEMENT',
  'FEEDBACK_RECEPTIVENESS',
]);
export type SoftSkill = z.infer<typeof SoftSkillSchema>;

/** Ranges rather than exact values: "6-10" years instead of "8". No overlap: 10 is in "6-10". */
export const ExperienceRangeSchema = z.enum(['0-2', '3-5', '6-10', '11+']);
export type ExperienceRange = z.infer<typeof ExperienceRangeSchema>;

/** Where a profile's data comes from. Not to be confused with the `GroupProfileSource` port. */
export const GroupProfileSourceKindSchema = z.enum(['TRAINER', 'TEST', 'QUESTIONNAIRE']);
export type GroupProfileSourceKind = z.infer<typeof GroupProfileSourceKindSchema>;

/**
 * Minimum number of learners for a sector or a soft skill to be shown on its own: below, the
 * learner could be recognized. Sectors go to OTHER; a soft skill below the threshold is left out.
 * Competency levels and experience ranges have no threshold: they ARE the spread of the group.
 */
export const MINORITY_THRESHOLD = 2;

/** Below this size, an "aggregated" profile would describe individuals. */
export const MIN_GROUP_SIZE = 5;

/** A group's profile is kept until the end of its session plus this many months, then purged. */
export const PROFILE_RETENTION_MONTHS = 3;

/** Well above a Technobel group: a larger size is a typing error (and overflows the database). */
export const MAX_GROUP_SIZE = 50;

const CountSchema = z.int().positive();
const LevelCountSchema = z.int().nonnegative();

const sumOf = (counts: readonly number[]): number => counts.reduce((total, n) => total + n, 0);

/** What describes a group, shared by a group profile and a persona. */
const groupDescription = {
  trainingCode: TrainingCodeSchema,
  size: z.int().min(MIN_GROUP_SIZE).max(MAX_GROUP_SIZE),
  backgrounds: z.array(z.strictObject({ sector: SectorSchema, count: CountSchema })).min(1),
  experience: z.array(z.strictObject({ range: ExperienceRangeSchema, count: CountSchema })).min(1),
  /** At least one: prerequisite gaps are the heart of the tool. "unknown" covers partial input. */
  competencies: z
    .array(
      z.strictObject({
        code: CompetencyCodeSchema,
        levels: z.strictObject({
          '0': LevelCountSchema,
          '1': LevelCountSchema,
          '2': LevelCountSchema,
          '3': LevelCountSchema,
          unknown: LevelCountSchema,
        }),
      }),
    )
    .min(1),
  softSkills: z.array(z.strictObject({ code: SoftSkillSchema, count: CountSchema })),
  participation: LowMediumHighSchema,
};

/** The description of a group, without anything that identifies it: also what the LLM receives. */
export type GroupDescription = z.infer<z.ZodObject<typeof groupDescription>>;

/**
 * Invariants of an aggregated description: each learner has exactly one sector, one experience
 * range and one level per competency, so those totals equal the group size.
 */
function checkGroupDescription(group: GroupDescription, ctx: z.RefinementCtx): void {
  const issue = (message: string, path: (string | number)[]) =>
    ctx.addIssue({ code: 'custom', message, path });

  if (hasDuplicates(group.backgrounds.map((b) => b.sector)))
    issue('Duplicate sector', ['backgrounds']);
  if (hasDuplicates(group.experience.map((e) => e.range))) issue('Duplicate range', ['experience']);
  if (hasDuplicates(group.competencies.map((c) => c.code)))
    issue('Duplicate competency', ['competencies']);
  if (hasDuplicates(group.softSkills.map((s) => s.code)))
    issue('Duplicate soft skill', ['softSkills']);

  group.backgrounds.forEach((background, index) => {
    if (background.sector !== 'OTHER' && background.count < MINORITY_THRESHOLD) {
      issue(
        `${background.sector} has fewer than ${MINORITY_THRESHOLD} learners: count them in OTHER`,
        ['backgrounds', index, 'count'],
      );
    }
  });
  group.competencies.forEach((competency, index) => {
    if (!competency.code.startsWith(`${group.trainingCode}-`)) {
      issue(`${competency.code} is not a competency of the ${group.trainingCode} training`, [
        'competencies',
        index,
        'code',
      ]);
    }
  });

  if (sumOf(group.backgrounds.map((b) => b.count)) !== group.size) {
    issue('Sector counts must add up to the group size', ['backgrounds']);
  }
  if (sumOf(group.experience.map((e) => e.count)) !== group.size) {
    issue('Experience counts must add up to the group size', ['experience']);
  }
  group.competencies.forEach((competency, index) => {
    if (sumOf(Object.values(competency.levels)) !== group.size) {
      issue(`Levels of ${competency.code} must add up to the group size`, [
        'competencies',
        index,
        'levels',
      ]);
    }
  });
  group.softSkills.forEach((softSkill, index) => {
    if (softSkill.count < MINORITY_THRESHOLD) {
      issue(
        `${softSkill.code} is declared by fewer than ${MINORITY_THRESHOLD} learners: leave it out`,
        ['softSkills', index, 'count'],
      );
    } else if (softSkill.count > group.size) {
      issue(`${softSkill.code} is declared by more learners than the group has`, [
        'softSkills',
        index,
        'count',
      ]);
    }
  });
}

export const GroupDescriptionSchema = z
  .strictObject(groupDescription)
  .superRefine(checkGroupDescription);

export const GroupProfileSchema = z
  .strictObject({
    groupId: IdSchema,
    ...groupDescription,
    sources: uniqueArray(GroupProfileSourceKindSchema).min(1),
    /** Incremented on each change and stored in the lesson plan (ADR-0003). */
    version: z.int().positive(),
    updatedAt: z.iso.datetime(),
  })
  .superRefine(checkGroupDescription);
export type GroupProfile = z.infer<typeof GroupProfileSchema>;

/**
 * What the trainer sends to create a group. The server sets the rest: id, version, sources (the
 * trainer's input, ADR-0003) and date of change. No persona: it prefills the form, the trainer's
 * input is what is saved (ADR-0003).
 */
export const NewLearnerGroupSchema = z.strictObject({
  description: GroupDescriptionSchema,
  /**
   * Last day of the session: the profile is purged PROFILE_RETENTION_MONTHS later. Beside the
   * profile rather than in it: it says when to forget the group, not what the group is like.
   */
  endDate: z.iso.date(),
});
export type NewLearnerGroup = z.infer<typeof NewLearnerGroupSchema>;

/**
 * A new version of a group's description, entered by its trainer (ADR-0003: the profile changes as
 * the trainer gets to know the group).
 */
export const GroupProfileUpdateSchema = z.strictObject({
  description: GroupDescriptionSchema,
  /**
   * The version the trainer started from. If the profile changed in between (another tab), the
   * update is refused rather than silently overwriting it.
   */
  expectedVersion: z.int().positive(),
});
export type GroupProfileUpdate = z.infer<typeof GroupProfileUpdateSchema>;

/** A learner group as its trainer reads it: its profile and the end of its session. */
export const LearnerGroupSchema = z.strictObject({
  profile: GroupProfileSchema,
  endDate: z.iso.date(),
});
export type LearnerGroup = z.infer<typeof LearnerGroupSchema>;

/**
 * What a prompt may contain about a group: an allow-list, so that a field added later to the
 * profile (an id, a label) never reaches the LLM by default (OWASP LLM02).
 */
export function toGroupPromptContext(profile: GroupProfile): GroupDescription {
  const { trainingCode, size, backgrounds, experience, competencies, softSkills, participation } =
    profile;
  return { trainingCode, size, backgrounds, experience, competencies, softSkills, participation };
}

/** A percentage of the group, as a whole number: the prefill turns it into a count. */
const ShareSchema = z.int().min(0).max(100);
const NonZeroShareSchema = z.int().min(1).max(100);

/** How the group spreads over the 4 levels of a competency. No `unknown`: a persona is an estimate. */
const LevelSharesSchema = z.strictObject({
  '0': ShareSchema,
  '1': ShareSchema,
  '2': ShareSchema,
  '3': ShareSchema,
});

/** A persona's spread describes the whole group: its shares add up to 100. */
export const PERCENT = 100;

/** Each spread describes the whole group, so its shares add up to 100. */
function checkGroupPersona(persona: GroupPersonaInput, ctx: z.RefinementCtx): void {
  const issue = (message: string, path: (string | number)[]) =>
    ctx.addIssue({ code: 'custom', message, path });

  if (hasDuplicates(persona.experience.map((e) => e.range)))
    issue('Duplicate range', ['experience']);
  if (hasDuplicates(persona.backgrounds.map((b) => b.sector)))
    issue('Duplicate sector', ['backgrounds']);

  if (sumOf(persona.experience.map((e) => e.share)) !== PERCENT) {
    issue('Experience shares must add up to 100', ['experience']);
  }
  if (
    persona.backgrounds.length > 0 &&
    sumOf(persona.backgrounds.map((b) => b.share)) !== PERCENT
  ) {
    issue('Sector shares must add up to 100', ['backgrounds']);
  }
  for (const role of ['target', 'prerequisites'] as const) {
    if (sumOf(Object.values(persona.levels[role])) !== PERCENT) {
      issue(`Level shares of ${role} competencies must add up to 100`, ['levels', role]);
    }
  }
}

const groupPersona = {
  id: SlugSchema,
  name: TextSchema.max(60),
  summary: TextSchema.max(300),
  experience: z
    .array(z.strictObject({ range: ExperienceRangeSchema, share: NonZeroShareSchema }))
    .min(1),
  /** Empty when the entry path says nothing of the sectors (career change): the trainer enters them. */
  backgrounds: z.array(z.strictObject({ sector: SectorSchema, share: NonZeroShareSchema })),
  /** Competencies the trainer targets, and their direct prerequisites (MaterialCompetencyKind). */
  levels: z.strictObject({ target: LevelSharesSchema, prerequisites: LevelSharesSchema }),
};
type GroupPersonaInput = z.infer<z.ZodObject<typeof groupPersona>>;

/**
 * A typical entry path the trainer picks, then adjusts (ADR-0003, revision of 2026-12-09): shared
 * by every training, so no training, competency code or size; in shares, scaled to the real group.
 * No participation nor soft skills: guessing them from an entry path would be a stereotype.
 * Name and summary are free text: written by the team as fixtures in V1, never sent to the LLM.
 */
export const GroupPersonaSchema = z.strictObject(groupPersona).superRefine(checkGroupPersona);
export type GroupPersona = z.infer<typeof GroupPersonaSchema>;
