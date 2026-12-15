// A real SQLite database (temporary, migrated) and the fake VectorStore (ADR-0007). The route and
// its failures of one step are tested in `reference-documents.controller.test.ts`.
import { Logger } from '@nestjs/common';
import { FakeVectorStore } from '@tandem/vector-store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { DeleteReferenceDocument } from './delete-reference-document.js';

let database: TemporaryDatabase;
let vectorStore: FakeVectorStore;
let documentId: string;

beforeEach(async () => {
  database = createTemporaryDatabase();
  await database.prisma.training.create({ data: { code: 'DEV', label: 'Développeur' } });
  vectorStore = new FakeVectorStore();
  ({ id: documentId } = await database.prisma.referenceDocument.create({
    data: {
      title: 'Documentation officielle de JavaScript',
      trainingCode: 'DEV',
      fingerprint: 'a'.repeat(64),
      pageCount: 1,
      flaggedPages: [],
      owner: 'TECHNOBEL',
      confidentiality: 'INTERNAL',
    },
  }));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await database.delete();
});

const deletion = () => ({ documentId, owner: 'TECHNOBEL', trainingCodes: ['DEV'] });
const deletedAt = async () =>
  (await database.prisma.referenceDocument.findUniqueOrThrow({ where: { id: documentId } }))
    .deletedAt;

describe('DeleteReferenceDocument', () => {
  it('gives up on an index that does not answer, and takes the mark back', async () => {
    vi.spyOn(vectorStore, 'removeReferenceDocument').mockReturnValue(new Promise(() => {}));

    await expect(
      new DeleteReferenceDocument(database.prisma, vectorStore, 10).execute(deletion()),
    ).rejects.toThrow('The index did not remove the chunks in time');

    await expect(deletedAt()).resolves.toBeNull();
  });

  it('logs the id only when the mark cannot be taken back', async () => {
    vi.spyOn(vectorStore, 'removeReferenceDocument').mockRejectedValue(new Error('index down'));
    const documents = database.prisma.referenceDocument;
    const update = documents.update.bind(documents);
    vi.spyOn(documents, 'update')
      .mockImplementationOnce(update)
      .mockRejectedValueOnce(new Error('database down'));
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    await expect(
      new DeleteReferenceDocument(database.prisma, vectorStore).execute(deletion()),
    ).rejects.toThrow('index down');

    expect(logged).toHaveBeenCalledExactlyOnceWith(
      `Chunks of deleted reference document ${documentId} may be left in the index`,
    );
  });
});
