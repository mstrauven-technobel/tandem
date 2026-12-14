// Lesson plan rules (recap, "Règles métier"). Pure functions: no framework, no I/O.
// The validation returns every violation at once, so the LLM can fix them all in one correction.
// The plan types come from the shared Zod schemas (Zod checks the shape, this file the rules).
// `validateLessonPlan` reads as a summary of the rules; each check follows, in that order.
//
// A violation's location gives POSITIONS in the plan (1st day, 3rd block), never the numbers the
// LLM wrote: a day numbered 0 or 1.5 is exactly what DAY_NUMBERING reports, and must still give a
// location that `ViolationLocationSchema` accepts.
import type {
  GenerationSource,
  LessonBlock,
  LessonDay,
  LessonPlanProposal,
  LessonPlanSettings,
} from '@tandem/schemas';
import { checkUnknownSources } from './generation-sources.js';
import type { GenerationViolation } from './generation-violation.js';

/**
 * @param providedSources The excerpts given to the LLM, the only sources a theory block may cite
 * (ADR-0012).
 */
export function validateLessonPlan(
  plan: LessonPlanProposal,
  settings: LessonPlanSettings,
  providedSources: readonly GenerationSource[],
): GenerationViolation[] {
  return [
    ...checkDayCount(plan, settings),
    ...checkDayNumbering(plan),
    ...checkTheoryTotal(plan, settings),
    ...checkStorylineContext(plan),
    ...checkStorylineHooks(plan),
    ...checkStorylineCoverage(plan),
    ...plan.days.flatMap((day, dayIndex) => {
      const dayPosition = dayIndex + 1;
      return [
        ...checkDurations(day, dayPosition),
        ...checkTheoryBlockLength(day, dayPosition, settings),
        ...checkAlternation(day, dayPosition),
        ...checkBreaks(day, dayPosition, settings),
        ...checkDayLength(day, dayPosition, settings),
        ...checkTheorySources(day, dayPosition, providedSources),
      ];
    }),
    ...checkRecapOrder(plan),
    ...checkImposedActivities(plan, settings),
  ];
}

/** The sources a plan cites: only the theory blocks cite (ADR-0012). */
export function lessonPlanCitedSources(plan: LessonPlanProposal): GenerationSource[] {
  return plan.days.flatMap((day) =>
    day.blocks.flatMap((block) => (block.kind === 'THEORY' ? block.sources : [])),
  );
}

const sumDurations = (blocks: readonly LessonBlock[]): number =>
  blocks.reduce((total, block) => total + block.durationMin, 0);

/** The trainer plans "over Y days" (CA2): a constraint, not a ceiling. */
function checkDayCount(
  plan: LessonPlanProposal,
  settings: LessonPlanSettings,
): GenerationViolation[] {
  if (plan.days.length === settings.dayCount) return [];
  return [
    {
      rule: 'DAY_COUNT',
      message: `The plan has ${plan.days.length} day(s), expected exactly ${settings.dayCount}.`,
      location: {},
    },
  ];
}

/** Days are numbered 1, 2, 3… in order: a duplicated day would escape the day length check. */
function checkDayNumbering(plan: LessonPlanProposal): GenerationViolation[] {
  return plan.days.flatMap((day, dayIndex) =>
    day.day === dayIndex + 1
      ? []
      : [
          {
            rule: 'DAY_NUMBERING' as const,
            message: `Day in position ${dayIndex + 1} is numbered ${day.day}; days must be numbered 1, 2, 3… in order.`,
            location: { day: dayIndex + 1 },
          },
        ],
  );
}

function checkTheoryTotal(
  plan: LessonPlanProposal,
  settings: LessonPlanSettings,
): GenerationViolation[] {
  const theory = sumDurations(
    plan.days.flatMap((day) => day.blocks.filter((block) => block.kind === 'THEORY')),
  );
  if (theory === settings.theoryDurationMin) return [];
  return [
    {
      rule: 'THEORY_TOTAL',
      message: `Total theory is ${theory} min, expected ${settings.theoryDurationMin} min.`,
      location: {},
    },
  ];
}

/** The storyline gives the plan its context (CA2). */
function checkStorylineContext(plan: LessonPlanProposal): GenerationViolation[] {
  if (plan.storyline.context.trim() !== '') return [];
  return [
    { rule: 'STORYLINE_CONTEXT_EMPTY', message: 'The storyline has no context.', location: {} },
  ];
}

/** Each hook names a day of the plan and has a text. */
function checkStorylineHooks(plan: LessonPlanProposal): GenerationViolation[] {
  return plan.storyline.hooks.flatMap((hook): GenerationViolation[] => {
    const dayIndex = plan.days.findIndex((day) => day.day === hook.day);
    if (dayIndex === -1) {
      // No position to give: the day the hook names is not in the plan.
      return [
        {
          rule: 'STORYLINE_HOOK_UNKNOWN_DAY',
          message: `A storyline hook refers to day ${hook.day}, which is not in the plan.`,
          location: {},
        },
      ];
    }
    if (hook.text.trim() === '') {
      return [
        {
          rule: 'STORYLINE_HOOK_EMPTY',
          message: `A storyline hook of day ${hook.day} has no text.`,
          location: { day: dayIndex + 1 },
        },
      ];
    }
    return [];
  });
}

/** Every day refers to the storyline at least once. */
function checkStorylineCoverage(plan: LessonPlanProposal): GenerationViolation[] {
  return plan.days.flatMap((day, dayIndex): GenerationViolation[] =>
    plan.storyline.hooks.some((hook) => hook.day === day.day)
      ? []
      : [
          {
            rule: 'STORYLINE_MISSING',
            message: `Day ${day.day} never refers to the storyline.`,
            location: { day: dayIndex + 1 },
          },
        ],
  );
}

/** Without this check, a 0 min break would reset the break counter, and a negative block would shorten a day. */
function checkDurations(day: LessonDay, dayPosition: number): GenerationViolation[] {
  return day.blocks.flatMap((block, blockIndex) =>
    Number.isInteger(block.durationMin) && block.durationMin > 0
      ? []
      : [
          {
            rule: 'INVALID_DURATION' as const,
            message: `Block ${blockIndex + 1} of day ${dayPosition} lasts ${block.durationMin} min; a duration must be a whole number of minutes above 0.`,
            location: { day: dayPosition, block: blockIndex + 1 },
          },
        ],
  );
}

function checkTheoryBlockLength(
  day: LessonDay,
  dayPosition: number,
  settings: LessonPlanSettings,
): GenerationViolation[] {
  return day.blocks.flatMap((block, blockIndex) =>
    block.kind === 'THEORY' && block.durationMin > settings.maxTheoryBlockMin
      ? [
          {
            rule: 'THEORY_BLOCK_TOO_LONG' as const,
            message: `Theory block ${blockIndex + 1} of day ${dayPosition} lasts ${block.durationMin} min, maximum is ${settings.maxTheoryBlockMin} min.`,
            location: { day: dayPosition, block: blockIndex + 1 },
          },
        ]
      : [],
  );
}

/** Between two theory blocks of a day, learners must practise: a break or a recap is not enough. */
function checkAlternation(day: LessonDay, dayPosition: number): GenerationViolation[] {
  const violations: GenerationViolation[] = [];
  /** Position of the last theory block not yet followed by practice. */
  let previousTheory: number | undefined;

  day.blocks.forEach((block, blockIndex) => {
    if (block.kind === 'PRACTICE' || block.kind === 'ACTIVITY') {
      previousTheory = undefined;
    } else if (block.kind === 'THEORY') {
      if (previousTheory !== undefined) {
        violations.push({
          rule: 'THEORY_WITHOUT_PRACTICE',
          message: `Theory blocks ${previousTheory} and ${blockIndex + 1} of day ${dayPosition} follow each other without practice.`,
          location: { day: dayPosition, block: blockIndex + 1 },
        });
      }
      previousTheory = blockIndex + 1;
    }
  });
  return violations;
}

function checkBreaks(
  day: LessonDay,
  dayPosition: number,
  settings: LessonPlanSettings,
): GenerationViolation[] {
  const violations: GenerationViolation[] = [];
  let stretch = 0;

  day.blocks.forEach((block, blockIndex) => {
    if (block.kind === 'BREAK') {
      stretch = 0;
      return;
    }
    const before = stretch;
    stretch += block.durationMin;
    // Report once per stretch, on the block that crosses the limit.
    if (before <= settings.breakEveryMin && stretch > settings.breakEveryMin) {
      violations.push({
        rule: 'BREAK_MISSING',
        message: `Day ${dayPosition} reaches ${stretch} min without a break at block ${blockIndex + 1}, maximum is ${settings.breakEveryMin} min.`,
        location: { day: dayPosition, block: blockIndex + 1 },
      });
    }
  });
  return violations;
}

function checkDayLength(
  day: LessonDay,
  dayPosition: number,
  settings: LessonPlanSettings,
): GenerationViolation[] {
  const length = sumDurations(day.blocks);
  if (length <= settings.dayLengthMin) return [];
  return [
    {
      rule: 'DAY_TOO_LONG',
      message: `Day ${day.day} lasts ${length} min, maximum is ${settings.dayLengthMin} min.`,
      location: { day: dayPosition },
    },
  ];
}

/**
 * Each notion taught comes from a section given to the LLM (ADR-0012, OWASP LLM09). The message
 * names the block by its position, never by its title: the title is written by the LLM.
 */
function checkTheorySources(
  day: LessonDay,
  dayPosition: number,
  providedSources: readonly GenerationSource[],
): GenerationViolation[] {
  return day.blocks.flatMap((block, blockIndex) => {
    if (block.kind !== 'THEORY') return [];
    const location = { day: dayPosition, block: blockIndex + 1 };
    const where = `block ${blockIndex + 1} of day ${dayPosition}`;
    return block.sources.length === 0
      ? [
          {
            rule: 'THEORY_SOURCE_MISSING' as const,
            message: `The theory ${where} cites no source; cite the excerpts its notions come from.`,
            location,
          },
        ]
      : checkUnknownSources(block.sources, providedSources, location, where);
  });
}

/** The LLM may write "Variables" in the theory and "variables " in the recap: same notion. */
const normalizeNotion = (notion: string): string => notion.trim().toLowerCase();

/** A recap may only review notions already taught, earlier in the plan. */
function checkRecapOrder(plan: LessonPlanProposal): GenerationViolation[] {
  const violations: GenerationViolation[] = [];
  const taught = new Set<string>();

  plan.days.forEach((day, dayIndex) => {
    day.blocks.forEach((block, blockIndex) => {
      if (block.kind === 'THEORY') {
        block.notions.forEach((notion) => taught.add(normalizeNotion(notion)));
      } else if (block.kind === 'RECAP') {
        const notYetTaught = block.notions.filter((notion) => !taught.has(normalizeNotion(notion)));
        if (notYetTaught.length > 0) {
          violations.push({
            rule: 'RECAP_BEFORE_NOTION',
            message: `Recap block ${blockIndex + 1} of day ${dayIndex + 1} reviews ${notYetTaught.length} notion(s) not taught in an earlier theory block.`,
            location: { day: dayIndex + 1, block: blockIndex + 1 },
          });
        }
      }
    });
  });
  return violations;
}

function checkImposedActivities(
  plan: LessonPlanProposal,
  settings: LessonPlanSettings,
): GenerationViolation[] {
  const planned = new Set(
    plan.days.flatMap((day) =>
      day.blocks.flatMap((block) => (block.kind === 'ACTIVITY' ? [block.activityCode] : [])),
    ),
  );
  return settings.imposedActivities
    .filter((code) => !planned.has(code))
    .map((code) => ({
      rule: 'IMPOSED_ACTIVITY_MISSING',
      message: `Imposed activity "${code}" is missing from the plan.`,
      location: {},
    }));
}
