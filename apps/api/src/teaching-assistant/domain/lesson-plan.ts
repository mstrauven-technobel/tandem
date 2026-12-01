// Lesson plan rules (recap, "Règles métier"). Pure functions: no framework, no I/O.
// The validation returns every violation at once, so the LLM can fix them all in one correction.

interface LessonBlockBase {
  title: string;
  durationMin: number;
}

// One type per kind of block (discriminated union on `kind`): a practice block cannot carry
// notions, and an activity block cannot lack its code.
export interface TheoryBlock extends LessonBlockBase {
  kind: 'THEORY';
  notions: readonly string[];
}
export interface PracticeBlock extends LessonBlockBase {
  kind: 'PRACTICE';
}
export interface ActivityBlock extends LessonBlockBase {
  kind: 'ACTIVITY';
  /** Matched against the imposed activities of the settings. */
  activityCode: string;
}
export interface RecapBlock extends LessonBlockBase {
  kind: 'RECAP';
  notions: readonly string[];
}
export interface BreakBlock extends LessonBlockBase {
  kind: 'BREAK';
}
export type LessonBlock = TheoryBlock | PracticeBlock | ActivityBlock | RecapBlock | BreakBlock;

export interface LessonDay {
  /** Numbered 1, 2, 3… in the order of the plan. */
  day: number;
  blocks: readonly LessonBlock[];
}

export interface StorylineHook {
  day: number;
  sequence: number;
  text: string;
}

export interface Storyline {
  context: string;
  hooks: readonly StorylineHook[];
}

export interface LessonPlanSettings {
  /** Requested theory time. Practice, activities and breaks come on top of it. */
  theoryDurationMin: number;
  dayLengthMin: number;
  maxTheoryBlockMin: number;
  /** Longest stretch without a break. */
  breakEveryMin: number;
  imposedActivities: readonly string[];
}

export interface LessonPlanProposal {
  storyline: Storyline;
  content: readonly LessonDay[];
}

export type LessonPlanRule =
  | 'INVALID_DURATION'
  | 'DAY_NUMBERING'
  | 'THEORY_TOTAL'
  | 'STORYLINE_MISSING'
  | 'STORYLINE_INVALID'
  | 'THEORY_BLOCK_TOO_LONG'
  | 'THEORY_WITHOUT_PRACTICE'
  | 'BREAK_MISSING'
  | 'RECAP_BEFORE_NOTION'
  | 'IMPOSED_ACTIVITY_MISSING'
  | 'DAY_TOO_LONG';

export interface LessonPlanViolation {
  rule: LessonPlanRule;
  message: string;
  day?: number;
}

export function validateLessonPlan(
  plan: LessonPlanProposal,
  settings: LessonPlanSettings,
): LessonPlanViolation[] {
  return [
    ...checkDayNumbering(plan),
    ...checkTheoryTotal(plan, settings),
    ...checkStoryline(plan),
    ...plan.content.flatMap((day) => [
      ...checkDurations(day),
      ...checkTheoryBlockLength(day, settings),
      ...checkAlternation(day),
      ...checkBreaks(day, settings),
      ...checkDayLength(day, settings),
    ]),
    ...checkRecapOrder(plan),
    ...checkImposedActivities(plan, settings),
  ];
}

const sumDurations = (blocks: readonly LessonBlock[]): number =>
  blocks.reduce((total, block) => total + block.durationMin, 0);

/** Without this check, a 0 min break would reset the break counter, and a negative block would shorten a day. */
function checkDurations(day: LessonDay): LessonPlanViolation[] {
  return day.blocks
    .filter((block) => !Number.isInteger(block.durationMin) || block.durationMin <= 0)
    .map((block) => ({
      rule: 'INVALID_DURATION',
      message: `Block "${block.title}" lasts ${block.durationMin} min; a duration must be a whole number of minutes above 0.`,
      day: day.day,
    }));
}

/** Days are numbered 1, 2, 3… in order: a duplicated day would escape the day length check. */
function checkDayNumbering(plan: LessonPlanProposal): LessonPlanViolation[] {
  return plan.content.flatMap((day, index) =>
    day.day === index + 1
      ? []
      : [
          {
            rule: 'DAY_NUMBERING' as const,
            message: `Day in position ${index + 1} is numbered ${day.day}; days must be numbered 1, 2, 3… in order.`,
            day: day.day,
          },
        ],
  );
}

function checkTheoryTotal(
  plan: LessonPlanProposal,
  settings: LessonPlanSettings,
): LessonPlanViolation[] {
  const theory = sumDurations(
    plan.content.flatMap((day) => day.blocks.filter((block) => block.kind === 'THEORY')),
  );
  if (theory === settings.theoryDurationMin) return [];
  return [
    {
      rule: 'THEORY_TOTAL',
      message: `Total theory is ${theory} min, expected ${settings.theoryDurationMin} min.`,
    },
  ];
}

function checkStoryline(plan: LessonPlanProposal): LessonPlanViolation[] {
  const { context, hooks } = plan.storyline;
  const days = new Set(plan.content.map((day) => day.day));
  const violations: LessonPlanViolation[] = [];

  if (context.trim() === '') {
    violations.push({ rule: 'STORYLINE_INVALID', message: 'The storyline has no context.' });
  }
  for (const hook of hooks) {
    if (!days.has(hook.day)) {
      violations.push({
        rule: 'STORYLINE_INVALID',
        message: `A storyline hook refers to day ${hook.day}, which is not in the plan.`,
      });
    } else if (hook.text.trim() === '') {
      violations.push({
        rule: 'STORYLINE_INVALID',
        message: `A storyline hook of day ${hook.day} has no text.`,
        day: hook.day,
      });
    }
  }
  for (const day of plan.content) {
    if (!hooks.some((hook) => hook.day === day.day)) {
      violations.push({
        rule: 'STORYLINE_MISSING',
        message: `Day ${day.day} never refers to the storyline.`,
        day: day.day,
      });
    }
  }
  return violations;
}

function checkTheoryBlockLength(
  day: LessonDay,
  settings: LessonPlanSettings,
): LessonPlanViolation[] {
  return day.blocks
    .filter((block) => block.kind === 'THEORY' && block.durationMin > settings.maxTheoryBlockMin)
    .map((block) => ({
      rule: 'THEORY_BLOCK_TOO_LONG',
      message: `Theory block "${block.title}" lasts ${block.durationMin} min, maximum is ${settings.maxTheoryBlockMin} min.`,
      day: day.day,
    }));
}

/** Between two theory blocks of a day, learners must practise: a break or a recap is not enough. */
function checkAlternation(day: LessonDay): LessonPlanViolation[] {
  const violations: LessonPlanViolation[] = [];
  let previousTheory: TheoryBlock | undefined;

  for (const block of day.blocks) {
    if (block.kind === 'PRACTICE' || block.kind === 'ACTIVITY') {
      previousTheory = undefined;
    } else if (block.kind === 'THEORY') {
      if (previousTheory) {
        violations.push({
          rule: 'THEORY_WITHOUT_PRACTICE',
          message: `Theory blocks "${previousTheory.title}" and "${block.title}" follow each other without practice.`,
          day: day.day,
        });
      }
      previousTheory = block;
    }
  }
  return violations;
}

function checkBreaks(day: LessonDay, settings: LessonPlanSettings): LessonPlanViolation[] {
  const violations: LessonPlanViolation[] = [];
  let stretch = 0;

  for (const block of day.blocks) {
    if (block.kind === 'BREAK') {
      stretch = 0;
      continue;
    }
    const before = stretch;
    stretch += block.durationMin;
    // Report once per stretch, on the block that crosses the limit.
    if (before <= settings.breakEveryMin && stretch > settings.breakEveryMin) {
      violations.push({
        rule: 'BREAK_MISSING',
        message: `Day ${day.day} reaches ${stretch} min without a break at "${block.title}", maximum is ${settings.breakEveryMin} min.`,
        day: day.day,
      });
    }
  }
  return violations;
}

function checkDayLength(day: LessonDay, settings: LessonPlanSettings): LessonPlanViolation[] {
  const length = sumDurations(day.blocks);
  if (length <= settings.dayLengthMin) return [];
  return [
    {
      rule: 'DAY_TOO_LONG',
      message: `Day ${day.day} lasts ${length} min, maximum is ${settings.dayLengthMin} min.`,
      day: day.day,
    },
  ];
}

/** The LLM may write "Variables" in the theory and "variables " in the recap: same notion. */
const normalizeNotion = (notion: string): string => notion.trim().toLowerCase();

/** A recap may only review notions already taught, earlier in the plan. */
function checkRecapOrder(plan: LessonPlanProposal): LessonPlanViolation[] {
  const violations: LessonPlanViolation[] = [];
  const taught = new Set<string>();

  for (const day of plan.content) {
    for (const block of day.blocks) {
      if (block.kind === 'THEORY') {
        block.notions.forEach((notion) => taught.add(normalizeNotion(notion)));
      } else if (block.kind === 'RECAP') {
        const notYetTaught = block.notions.filter((notion) => !taught.has(normalizeNotion(notion)));
        if (notYetTaught.length > 0) {
          violations.push({
            rule: 'RECAP_BEFORE_NOTION',
            message: `Recap "${block.title}" reviews notions not taught yet: ${notYetTaught.join(', ')}.`,
            day: day.day,
          });
        }
      }
    }
  }
  return violations;
}

function checkImposedActivities(
  plan: LessonPlanProposal,
  settings: LessonPlanSettings,
): LessonPlanViolation[] {
  const planned = new Set(
    plan.content.flatMap((day) =>
      day.blocks.flatMap((block) => (block.kind === 'ACTIVITY' ? [block.activityCode] : [])),
    ),
  );
  return settings.imposedActivities
    .filter((code) => !planned.has(code))
    .map((code) => ({
      rule: 'IMPOSED_ACTIVITY_MISSING',
      message: `Imposed activity "${code}" is missing from the plan.`,
    }));
}
