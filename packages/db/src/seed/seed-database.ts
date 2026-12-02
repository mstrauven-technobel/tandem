// Loads validated seed data into an empty database, in one transaction: all or nothing.
import type { PrismaClient } from '../generated/prisma/client.js';
import { MaterialCompetencyKind } from '../generated/prisma/enums.js';
import type { SeedData } from './load-seed-data.js';

/**
 * Refuses a database that already has data, rather than merging: material versions cannot be
 * updated (trigger), and a merge would hide what was there before. Reset the database first.
 */
export async function seedDatabase(prisma: PrismaClient, data: SeedData): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // The tables without a parent: any other row depends on one of them.
    const counts = [
      await tx.training.count(),
      await tx.teachingMethod.count(),
      await tx.trainer.count(),
    ];
    if (counts.some((count) => count > 0)) {
      throw new Error(
        'The database is not empty: reset it first (npm run migrate:reset -w packages/db)',
      );
    }

    await tx.training.createMany({ data: data.trainings });

    // Competencies first, then their prerequisites: a prerequisite refers to another competency.
    await tx.competency.createMany({
      data: data.competencies.map(({ code, trainingCode, label, levelDescriptions }) => ({
        code,
        trainingCode,
        label,
        levelDescriptions,
      })),
    });
    await tx.competencyPrerequisite.createMany({
      data: data.competencies.flatMap(({ code, prerequisites }) =>
        prerequisites.map((prerequisiteCode) => ({ competencyCode: code, prerequisiteCode })),
      ),
    });

    // The card itself goes to ChromaDB (indexer); the table only lets trainers refer to it.
    await tx.teachingMethod.createMany({
      data: data.teachingMethods.map(({ code, name }) => ({ code, name })),
    });

    for (const trainer of data.trainers) {
      await tx.trainer.create({
        data: {
          id: trainer.trainerId,
          displayName: trainer.displayName,
          ...trainer.planPreferences,
          trainings: { create: trainer.trainings.map((trainingCode) => ({ trainingCode })) },
          methods: {
            create: [
              ...trainer.methodComfort.map(({ methodCode, level }) => ({
                methodCode,
                comfort: level,
              })),
              ...trainer.excludedMethods.map(({ methodCode, reason }) => ({
                methodCode,
                excluded: true,
                exclusionReason: reason ?? null,
              })),
            ],
          },
        },
      });
    }

    // The sections go to ChromaDB (indexer); the database tracks the material and its version.
    for (const material of data.courseMaterials) {
      await tx.courseMaterial.create({
        data: {
          id: material.id,
          trainingCode: material.trainingCode,
          title: material.title,
          module: material.module,
          currentVersion: material.version,
          versions: {
            create: {
              version: material.version,
              templateVersion: material.templateVersion,
              competencies: {
                create: [
                  ...material.targetCompetencies.map((competencyCode) => ({
                    competencyCode,
                    kind: MaterialCompetencyKind.TARGET,
                  })),
                  ...material.prerequisiteCompetencies.map((competencyCode) => ({
                    competencyCode,
                    kind: MaterialCompetencyKind.PREREQUISITE,
                  })),
                ],
              },
            },
          },
        },
      });
    }
  });
}
