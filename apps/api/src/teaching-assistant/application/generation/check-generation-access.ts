// Access check shared by the generations (A01): the trainer teaches the training, and the group, if
// any, is theirs and of that training. Everything is refused before the MCP and the LLM are called.
import type { GroupProfile, Trainer, TrainingCode } from '@tandem/schemas';
import type { LearnerGroupsService } from '../../../learner-groups/learner-groups.service.js';
import type { TrainersService } from '../../../trainers/trainers.service.js';

export type GenerationAccess =
  /** The trainer and the verified profile: reused as they are, never read again by their id. */
  | { status: 'ALLOWED'; trainer: Trainer; profile: GroupProfile | null }
  /** Same answer for "does not exist" and "not yours": nothing is learnt of the others (A01). */
  | { status: 'TRAINING_NOT_TAUGHT' | 'GROUP_NOT_FOUND' };

/** @param trainerId From the session only, never from the request (A01). */
export async function checkGenerationAccess(
  services: { trainers: TrainersService; groups: LearnerGroupsService },
  trainerId: string,
  request: { trainingCode: TrainingCode; groupId?: string },
): Promise<GenerationAccess> {
  const trainer = await services.trainers.findProfile(trainerId);
  if (!trainer?.trainings.includes(request.trainingCode)) {
    return { status: 'TRAINING_NOT_TAUGHT' };
  }
  if (request.groupId === undefined) return { status: 'ALLOWED', trainer, profile: null };

  // Filtered by trainer in the query itself, never checked afterwards.
  const group = await services.groups.findForTrainer(trainerId, request.groupId);
  // A group of another training would describe other learners: treated as not found.
  if (group?.profile.trainingCode !== request.trainingCode) return { status: 'GROUP_NOT_FOUND' };
  return { status: 'ALLOWED', trainer, profile: group.profile };
}
