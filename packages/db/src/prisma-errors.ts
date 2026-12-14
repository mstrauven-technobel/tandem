// Prisma error codes the services turn into a business answer. One place, so a code is never
// misspelt in one module and right in another.

const hasPrismaCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code;

/** P2025: an update or a delete whose `where` matched no row. */
export const isRecordNotFound = (error: unknown): boolean => hasPrismaCode(error, 'P2025');

/** P2003: a foreign key that points to nothing (also how Prisma reports a trigger abort). */
export const isForeignKeyViolation = (error: unknown): boolean => hasPrismaCode(error, 'P2003');
