// `npm run seed -w packages/db`: validates `data/` and loads it into the database.
// Run from packages/db, like the Prisma CLI: `file:./dev.db` is the same file for both.
// `-- --skip-if-seeded`: a database already seeded is left as it is, without an error (the demo's
// init service, ADR-0018). Without it, a database that is not empty is refused.
import { createPrismaClient } from '../client.js';
import { DATA_DIR, loadSeedData } from './load-seed-data.js';
import { isSeeded, seedDatabase } from './seed-database.js';

const url = process.env.DATABASE_URL ?? 'file:./dev.db';
const skipIfSeeded = process.argv.includes('--skip-if-seeded');

// Validate everything before opening the database: an invalid file changes nothing.
const data = loadSeedData(DATA_DIR);
const prisma = createPrismaClient(url);
try {
  if (skipIfSeeded && (await isSeeded(prisma))) {
    console.log('The database is already seeded: nothing to do');
  } else {
    await seedDatabase(prisma, data);
    console.log(
      `Seeded ${data.trainings.length} trainings, ${data.competencies.length} competencies, ` +
        `${data.teachingMethods.length} teaching methods, ${data.trainers.length} trainers ` +
        `(${data.personas.length} personas validated). Course materials: npm run index -w tools/indexer`,
    );
  }
} finally {
  await prisma.$disconnect();
}
