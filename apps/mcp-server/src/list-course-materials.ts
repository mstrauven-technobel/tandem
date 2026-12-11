import type { PrismaClient } from '@tandem/db';
import type { CourseMaterialListFilter } from '@tandem/schemas';
import { removeInvisibleCharacters } from '@tandem/untrusted-content';

export const NO_MATERIAL = 'No course material for this training.';

/**
 * Every material and its current version, from SQLite (the text itself is in ChromaDB). Titles and
 * modules are short labels written by Technobel and validated by Zod at indexing: shown as they
 * are, only stripped of what the trainer would not see.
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
        `- ${id}: ${removeInvisibleCharacters(title)} (training ${trainingCode}, module ${removeInvisibleCharacters(module)}, version ${currentVersion})`,
    )
    .join('\n');
}
