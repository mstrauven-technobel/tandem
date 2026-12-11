// The trainer's validation (ADR-0006, revision of 2026-12-11): a generation waiting for it becomes
// APPROVED, frozen by the trigger `generations_approved_immutable`, and only then printable.
import type { PrismaClient } from '@tandem/db';

export type ApproveGenerationResult =
  { status: 'APPROVED'; validatedAt: Date } | { status: 'NOT_FOUND' | 'NOT_PENDING' };

export class ApproveGeneration {
  constructor(private readonly prisma: PrismaClient) {}

  async execute(trainerId: string, generationId: string): Promise<ApproveGenerationResult> {
    const validatedAt = new Date();
    // The conditions and the change in one update: two validations at once approve only once.
    const { count } = await this.prisma.generation.updateMany({
      where: { id: generationId, trainerId, status: 'PENDING_VALIDATION' },
      data: { status: 'APPROVED', validatedAt },
    });
    if (count === 1) return { status: 'APPROVED', validatedAt };
    // Another trainer's generation is "not found", like one that does not exist (A01).
    const existing = await this.prisma.generation.findFirst({
      where: { id: generationId, trainerId },
      select: { id: true },
    });
    return { status: existing ? 'NOT_PENDING' : 'NOT_FOUND' };
  }
}
