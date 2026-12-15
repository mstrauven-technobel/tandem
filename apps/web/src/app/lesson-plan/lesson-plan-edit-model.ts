import type { LessonBlock, LessonPlanProposal } from '@tandem/schemas';

/**
 * What the trainer may change in a plan (dev decision n° 18b): texts and durations. The frame
 * (days, blocks, their kind, notions and sources, the hooks' days) is not in the form: it is
 * copied back from the plan, so the edit cannot change it.
 */
export interface LessonPlanEditModel {
  context: string;
  hooks: { day: number; text: string }[];
  days: {
    day: number;
    blocks: { kind: LessonBlock['kind']; title: string; durationMin: number }[];
  }[];
}

export function toLessonPlanEditModel({
  storyline,
  days,
}: LessonPlanProposal): LessonPlanEditModel {
  return {
    context: storyline.context,
    hooks: storyline.hooks.map(({ day, text }) => ({ day, text })),
    days: days.map(({ day, blocks }) => ({
      day,
      blocks: blocks.map(({ kind, title, durationMin }) => ({ kind, title, durationMin })),
    })),
  };
}

/** The plan with the trainer's texts and durations, everything else as it was. */
export function applyEdits(
  plan: LessonPlanProposal,
  edits: LessonPlanEditModel,
): LessonPlanProposal {
  return {
    storyline: {
      context: edits.context.trim(),
      hooks: plan.storyline.hooks.map((hook, index) => ({
        ...hook,
        text: edits.hooks[index]?.text.trim() ?? hook.text,
      })),
    },
    days: plan.days.map((day, dayIndex) => ({
      ...day,
      blocks: day.blocks.map((block, blockIndex) => {
        const edit = edits.days[dayIndex]?.blocks[blockIndex];
        return edit ? { ...block, title: edit.title.trim(), durationMin: edit.durationMin } : block;
      }),
    })),
  };
}
