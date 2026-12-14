// The trainer checks the solution of one exercise of a card (OWASP LLM09, ADR-0006, revision of
// 2026-12-14): VERIFIED once read, back to TO_VERIFY if they change their mind. Only while the card
// waits for validation: approved, it is frozen.
import type { PrismaClient } from '@tandem/db';
import { GeneratedTeachingMethodSchema, type SolutionStatus } from '@tandem/schemas';

export type UpdateSolutionStatusResult = {
  status: 'UPDATED' | 'NOT_FOUND' | 'NOT_PENDING' | 'EXERCISE_NOT_FOUND';
};

export class UpdateSolutionStatus {
  constructor(private readonly prisma: PrismaClient) {}

  /** `exerciseNumber` counts from 1, as the positions of the remaining errors. */
  async execute(
    trainerId: string,
    generationId: string,
    exerciseNumber: number,
    solutionStatus: SolutionStatus,
  ): Promise<UpdateSolutionStatusResult> {
    // Another trainer's card is "not found", like one that does not exist (A01).
    const generation = await this.prisma.generation.findFirst({
      where: { id: generationId, trainerId, kind: 'TEACHING_METHOD' },
      select: { status: true, content: true },
    });
    if (generation === null) return { status: 'NOT_FOUND' };
    if (generation.status !== 'PENDING_VALIDATION') return { status: 'NOT_PENDING' };

    const card = GeneratedTeachingMethodSchema.parse(generation.content);
    const exercises = card.exercises ?? [];
    if (exerciseNumber > exercises.length) return { status: 'EXERCISE_NOT_FOUND' };

    const content = {
      ...card,
      exercises: exercises.map((exercise, index) =>
        index === exerciseNumber - 1 ? { ...exercise, solutionStatus } : exercise,
      ),
    };
    // The status in the condition: approved in between, the card is not changed (the trigger
    // `generations_approved_immutable` would refuse it anyway).
    const { count } = await this.prisma.generation.updateMany({
      where: { id: generationId, trainerId, status: 'PENDING_VALIDATION' },
      data: { content },
    });
    return { status: count === 1 ? 'UPDATED' : 'NOT_PENDING' };
  }
}
