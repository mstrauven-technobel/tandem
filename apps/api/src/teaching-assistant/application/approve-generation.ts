// The trainer's validation (ADR-0006, revision of 2026-12-11): a generation waiting for it becomes
// APPROVED, frozen by the trigger `generations_approved_immutable`, and only then printable. The
// solutions of its exercises become VERIFIED in the same update: the trainer has read them (n° 25).
import type { Prisma, PrismaClient } from '@tandem/db';
import { GeneratedTeachingMethodSchema } from '@tandem/schemas';

export type ApproveGenerationResult =
  { status: 'APPROVED'; validatedAt: Date } | { status: 'NOT_FOUND' | 'NOT_PENDING' };

export class ApproveGeneration {
  constructor(private readonly prisma: PrismaClient) {}

  async execute(trainerId: string, generationId: string): Promise<ApproveGenerationResult> {
    const generation = await this.prisma.generation.findFirst({
      where: { id: generationId, trainerId },
      select: { kind: true, status: true, content: true },
    });
    // Another trainer's generation is "not found", like one that does not exist (A01).
    if (generation === null) return { status: 'NOT_FOUND' };
    if (generation.status !== 'PENDING_VALIDATION') return { status: 'NOT_PENDING' };

    // No transaction: a teaching method card cannot be edited, so its content cannot change
    // between this read and the update. The update checks the trainer and the status again: two
    // validations at once approve only once.
    const validatedAt = new Date();
    const { count } = await this.prisma.generation.updateMany({
      where: { id: generationId, trainerId, status: 'PENDING_VALIDATION' },
      data: {
        status: 'APPROVED',
        validatedAt,
        ...(generation.kind === 'TEACHING_METHOD' && {
          content: withVerifiedSolutions(generation.content),
        }),
      },
    });
    return count === 1 ? { status: 'APPROVED', validatedAt } : { status: 'NOT_PENDING' };
  }
}

/** Parsed again: the content is JSON from the database, and the trigger freezes what is written. */
function withVerifiedSolutions(content: Prisma.JsonValue): Prisma.InputJsonValue {
  const card = GeneratedTeachingMethodSchema.parse(content);
  if (card.exercises === undefined) return card;
  return {
    ...card,
    exercises: card.exercises.map((exercise) => ({ ...exercise, solutionStatus: 'VERIFIED' })),
  };
}
