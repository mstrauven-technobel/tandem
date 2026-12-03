// `npm run seed -w packages/db`: validates `data/` and loads it into the database.
// Run from packages/db, like the Prisma CLI: `file:./dev.db` is the same file for both.
import { createPrismaClient } from '../client.js';
import { DATA_DIR, loadSeedData } from './load-seed-data.js';
import { seedDatabase } from './seed-database.js';

const url = process.env.DATABASE_URL ?? 'file:./dev.db';

// Validate everything before opening the database: an invalid file changes nothing.
const data = loadSeedData(DATA_DIR);
const prisma = createPrismaClient(url);
try {
  await seedDatabase(prisma, data);
  console.log(
    `Seeded ${data.trainings.length} trainings, ${data.competencies.length} competencies, ` +
      `${data.teachingMethods.length} teaching methods, ${data.trainers.length} trainers ` +
      `(${data.personas.length} personas validated). Course materials: npm run index -w tools/indexer`,
  );
} finally {
  await prisma.$disconnect();
}
