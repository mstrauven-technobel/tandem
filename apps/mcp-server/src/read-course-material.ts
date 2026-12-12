import type { PrismaClient } from '@tandem/db';
import { CourseMaterialSchema, type CourseMaterial } from '@tandem/schemas';

export const MATERIAL_NOT_STORED =
  'This material was indexed before whole materials were stored: run npm run index -w tools/indexer.';

/**
 * The current version of a material, whole, in the canvas format (ADR-0004, revision of
 * 2026-12-11). Revalidated by Zod: a JSON column accepts any JSON. Null for an unknown material.
 * @throws Error `MATERIAL_NOT_STORED` for a version indexed before the content column.
 */
export async function readCurrentMaterial(
  prisma: PrismaClient,
  materialId: string,
): Promise<CourseMaterial | null> {
  const material = await prisma.courseMaterial.findUnique({
    where: { id: materialId },
    select: { currentVersion: true },
  });
  if (!material) return null;
  const { content } = await prisma.materialVersion.findUniqueOrThrow({
    where: { materialId_version: { materialId, version: material.currentVersion } },
    select: { content: true },
  });
  if (content === null) throw new Error(MATERIAL_NOT_STORED);
  return CourseMaterialSchema.parse(content);
}
