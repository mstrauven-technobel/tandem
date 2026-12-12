import type { PrismaClient } from '@tandem/db';
import type { CourseMaterialListFilter } from '@tandem/schemas';

export const NO_MATERIAL = 'No course material for this training.';

/**
 * Every material and its current version, from SQLite. Titles and modules are short labels written
 * by Technobel, validated by Zod and checked free of invisible characters at indexing: shown as
 * they are, like the labels of the competency framework (cleaned at seeding).
 */
export async function listCourseMaterials(
  prisma: PrismaClient,
  { trainingCode }: CourseMaterialListFilter,
): Promise<string> {
  const materials = await prisma.courseMaterial.findMany({
    where: { trainingCode },
    select: { id: true, title: true, trainingCode: true, module: true, currentVersion: true },
    orderBy: [{ trainingCode: 'asc' }, { module: 'asc' }, { title: 'asc' }],
  });
  if (materials.length === 0) return NO_MATERIAL;
  return materials
    .map(
      ({ id, title, trainingCode, module, currentVersion }) =>
        `- ${id}: ${title} (training ${trainingCode}, module ${module}, version ${currentVersion})`,
    )
    .join('\n');
}
