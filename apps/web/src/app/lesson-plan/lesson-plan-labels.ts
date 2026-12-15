import type { LessonBlock } from '@tandem/schemas';

/** What the trainer reads for each kind of block, in the preview and in the editor. */
export const LESSON_BLOCK_KIND_LABELS: Record<LessonBlock['kind'], string> = {
  THEORY: 'Théorie',
  PRACTICE: 'Pratique',
  ACTIVITY: 'Activité',
  RECAP: 'Récap',
  BREAK: 'Pause',
};
