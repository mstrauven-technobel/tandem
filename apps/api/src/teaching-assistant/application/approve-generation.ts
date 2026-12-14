// The trainer's validation (ADR-0006, revisions of 2026-12-11 and 2026-12-14): a generation waiting
// for it becomes APPROVED, frozen by the trigger `generations_approved_immutable`. A card with a
// solution the trainer has not checked yet is refused: each one is checked on its own first.
import type { PrismaClient } from '@tandem/db';
import { GeneratedTeachingMethodSchema } from '@tandem/schemas';

export type ApproveGenerationResult =
  | { status: 'APPROVED'; validatedAt: Date }
  | { status: 'NOT_FOUND' | 'NOT_PENDING' | 'SOLUTIONS_TO_VERIFY' };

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
    if (generation.kind === 'TEACHING_METHOD' && hasSolutionToVerify(generation.content)) {
      return { status: 'SOLUTIONS_TO_VERIFY' };
    }

    // No transaction: only the trainer changes their generation, and the front sends one request
    // at a time. The update checks the trainer and the status again: two validations at once
    // approve only once.
    const validatedAt = new Date();
    const { count } = await this.prisma.generation.updateMany({
      where: { id: generationId, trainerId, status: 'PENDING_VALIDATION' },
      data: { status: 'APPROVED', validatedAt },
    });
    return count === 1 ? { status: 'APPROVED', validatedAt } : { status: 'NOT_PENDING' };
  }
}

/** Parsed again: the content is JSON from the database, stored by this API. */
function hasSolutionToVerify(content: unknown): boolean {
  const { exercises = [] } = GeneratedTeachingMethodSchema.parse(content);
  return exercises.some(({ solutionStatus }) => solutionStatus === 'TO_VERIFY');
}
