// What the trainer may change in a lesson plan before validating it (ADR-0006, revision of
// 2026-12-11; dev decision n° 18b): its texts and its durations. The frame of the plan stays as
// generated: the same days, the same blocks of the same kind with the same notions, sources and
// activity, the same storyline hooks. Pure: no framework, no I/O.
import type { LessonBlock, LessonPlanProposal } from '@tandem/schemas';

/** A block without what the trainer may change: its title and its duration. */
function frameOf(block: LessonBlock): Partial<LessonBlock> {
  const frame: Partial<LessonBlock> = { ...block };
  delete frame.title;
  delete frame.durationMin;
  return frame;
}

/** JSON of the same keys in the same order: the schemas give the order, so a plain comparison is enough. */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function keepsLessonPlanFrame(
  original: LessonPlanProposal,
  edited: LessonPlanProposal,
): boolean {
  const hooksFrame = (plan: LessonPlanProposal) =>
    plan.storyline.hooks.map(({ day, sequence }) => ({ day, sequence }));
  const daysFrame = (plan: LessonPlanProposal) =>
    plan.days.map(({ day, blocks }) => ({ day, blocks: blocks.map(frameOf) }));
  return (
    same(hooksFrame(original), hooksFrame(edited)) && same(daysFrame(original), daysFrame(edited))
  );
}
