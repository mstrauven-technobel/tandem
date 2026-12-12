import type { PrismaClient } from '@tandem/db';
import { CompetencySchema, type Competency, type CompetencyRequest } from '@tandem/schemas';

/**
 * The competencies of a training (or only some of them) and their direct prerequisites, in the
 * shape of the framework file. Revalidated by Zod: `levelDescriptions` is a JSON column.
 */
export async function readCompetencies(
  prisma: PrismaClient,
  { trainingCode, codes }: CompetencyRequest,
): Promise<Competency[]> {
  const rows = await prisma.competency.findMany({
    where: { trainingCode, ...(codes !== undefined && { code: { in: codes } }) },
    select: {
      code: true,
      trainingCode: true,
      label: true,
      levelDescriptions: true,
      prerequisites: { select: { prerequisiteCode: true }, orderBy: { prerequisiteCode: 'asc' } },
    },
    orderBy: { code: 'asc' },
  });
  return rows.map(({ prerequisites, ...competency }) =>
    CompetencySchema.parse({
      ...competency,
      prerequisites: prerequisites.map(({ prerequisiteCode }) => prerequisiteCode),
    }),
  );
}
