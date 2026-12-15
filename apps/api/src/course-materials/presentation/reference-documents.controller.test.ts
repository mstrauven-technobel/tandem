// POST /reference-documents through the real AppModule: guards, multer, Zod, the use case and a
// real SQLite database; the PDF reader and ChromaDB are the fakes (testing/test-app.ts).
import type { INestApplication } from '@nestjs/common';
import type { TrainerIdentity } from '@tandem/schemas';
import { FakeVectorStore } from '@tandem/vector-store';
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { startTestApp } from '../../testing/test-app.js';
import type { DocumentExtractor, ExtractedDocument } from '../application/document-extractor.js';
import { DOCUMENT_LIMITS } from '../domain/document-extraction.js';
import { FakeDocumentExtractor } from '../testing/fake-document-extractor.js';

const ALICE: TrainerIdentity = {
  trainerId: '0b6c3c1e-8f2a-4d7e-9a51-2f4d6b8c1a3e',
  displayName: 'Alice Martin',
};
const BRUNO: TrainerIdentity = {
  trainerId: '7d1e4f2a-3b5c-4e6d-8f9a-0b1c2d3e4f5a',
  displayName: 'Bruno Lambert',
};

let database: TemporaryDatabase;
let vectorStore: FakeVectorStore;
let app: INestApplication;
let url: string;
let webOrigin: string;
/** Changed by each test: the app calls whichever is current. */
let extractor: DocumentExtractor;
let trainer: TrainerIdentity | undefined;

beforeAll(async () => {
  database = createTemporaryDatabase();
  await database.prisma.training.createMany({
    data: [
      { code: 'DEV', label: 'Développeur' },
      { code: 'NET', label: 'Technicien réseau' },
    ],
  });
  // Alice teaches DEV only, Bruno NET only.
  for (const [{ trainerId, displayName }, trainingCode] of [
    [ALICE, 'DEV'],
    [BRUNO, 'NET'],
  ] as const) {
    await database.prisma.trainer.create({
      data: {
        id: trainerId,
        displayName,
        maxTheoryBlockMin: 45,
        dayLengthMin: 420,
        breakEveryMin: 90,
        trainings: { create: [{ trainingCode }] },
      },
    });
  }
  vectorStore = new FakeVectorStore();
  ({ app, url, webOrigin } = await startTestApp({
    prisma: database.prisma,
    vectorStore,
    documentExtractor: { extract: (bytes) => extractor.extract(bytes) },
    identityProvider: { identify: () => Promise.resolve(trainer ?? null) },
  }));
});

beforeEach(() => {
  extractor = FakeDocumentExtractor.withPages('Les boucles', 'La boucle while');
  trainer = ALICE;
});

afterAll(async () => {
  await app.close();
  await database.delete();
});

let fileCount = 0;
/** A different PDF each time (its fingerprint too), unless the content is given. */
const pdf = (content = `document ${++fileCount}`): Blob =>
  new Blob([new TextEncoder().encode(`%PDF-1.4 ${content}`)]);

interface Upload {
  /** Over the fields of a valid import; `undefined` leaves a field out. */
  fields?: Record<string, string | undefined>;
  files?: Blob[];
  origin?: string | null;
}

const upload = ({ fields, files = [pdf()], origin = webOrigin }: Upload = {}) => {
  const form = new FormData();
  const values = {
    title: 'Documentation officielle de JavaScript',
    trainingCode: 'DEV',
    confidentiality: 'PUBLIC',
    containsNoPersonalData: 'true',
    ...fields,
  };
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) form.append(name, value);
  }
  for (const file of files) form.append('file', file, 'doc.pdf');
  return fetch(`${url}/reference-documents`, {
    method: 'POST',
    headers: origin === null ? {} : { origin },
    body: form,
  });
};

/** An extractor that waits until the test lets it answer. */
function pausedExtractor(document: ExtractedDocument) {
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => (release = resolve));
  let started = (): void => undefined;
  const hasStarted = new Promise<void>((resolve) => (started = resolve));
  const paused: DocumentExtractor = {
    async extract() {
      started();
      await released;
      return document;
    },
  };
  return { paused, release, hasStarted };
}

describe('POST /reference-documents', () => {
  it('imports the PDF, owned by the organization of V1, and answers what the trainer must see', async () => {
    const response = await upload();

    expect(response.status).toBe(201);
    const result = (await response.json()) as { status: string; documentId: string };
    expect(result).toEqual({
      status: 'IMPORTED',
      documentId: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
      pageCount: 2,
      chunkCount: 2,
      flaggedPages: [],
      pagesWithoutText: [],
    });
    await expect(
      database.prisma.referenceDocument.findUniqueOrThrow({ where: { id: result.documentId } }),
    ).resolves.toMatchObject({
      owner: 'TECHNOBEL',
      confidentiality: 'PUBLIC',
      trainingCode: 'DEV',
    });
    await expect(
      vectorStore.searchReferenceChunks(
        '',
        { trainingCode: 'DEV', documentId: result.documentId },
        10,
      ),
    ).resolves.toHaveLength(2);
  });

  it('answers 200, not 201, for a file already indexed', async () => {
    const file = pdf('same file');
    await upload({ files: [file] });

    const response = await upload({ files: [file] });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: 'ALREADY_INDEXED' });
  });

  it('imports a file already indexed in another training as a document of its own', async () => {
    const file = pdf('shared file');
    const inDev = await upload({ files: [file] });
    const { documentId: devDocument } = (await inDev.json()) as { documentId: string };

    trainer = BRUNO;
    const inNet = await upload({ files: [file], fields: { trainingCode: 'NET' } });

    expect(inNet.status).toBe(201);
    const result = (await inNet.json()) as { status: string; documentId: string };
    expect(result.status).toBe('IMPORTED');
    // Nothing tells Bruno that the file exists in DEV.
    expect(result.documentId).not.toBe(devDocument);
  });

  it('refuses an import without the attestation that the PDF holds no personal data', async () => {
    const reader = FakeDocumentExtractor.withPages('Les boucles');
    extractor = reader;

    for (const containsNoPersonalData of [undefined, 'false', '']) {
      await expect(upload({ fields: { containsNoPersonalData } })).resolves.toHaveProperty(
        'status',
        400,
      );
    }
    expect(reader.calls).toHaveLength(0);
  });

  it('refuses a file that is not a PDF (415, NOT_A_PDF)', async () => {
    const response = await upload({ files: [new Blob(['<html>'])] });

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toEqual({ statusCode: 415, errorCode: 'NOT_A_PDF' });
  });

  it('turns a refusal of the reader into its closed code (422, ENCRYPTED)', async () => {
    extractor = new FakeDocumentExtractor('ENCRYPTED');

    const response = await upload();

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({ statusCode: 422, errorCode: 'ENCRYPTED' });
  });

  it('stops a file over 20 MB while it arrives, with the closed code (413, FILE_TOO_LARGE)', async () => {
    const tooLarge = new Blob([new Uint8Array(DOCUMENT_LIMITS.maxBytes + 1)]);

    const response = await upload({ files: [tooLarge] });

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      statusCode: 413,
      errorCode: 'FILE_TOO_LARGE',
    });
    // The lock was released: the next import goes through.
    await expect(upload()).resolves.toHaveProperty('status', 201);
  });

  it('refuses a training the trainer does not teach (403, TRAINING_NOT_TAUGHT), before reading', async () => {
    const reader = FakeDocumentExtractor.withPages('Les boucles');
    extractor = reader;

    const response = await upload({
      fields: { title: 'Doc', trainingCode: 'NET', confidentiality: 'PUBLIC' },
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      statusCode: 403,
      errorCode: 'TRAINING_NOT_TAUGHT',
    });
    // Nothing read, so nothing recorded nor indexed.
    expect(reader.calls).toHaveLength(0);
  });

  it('removes the invisible characters of the title, and refuses a title made only of them', async () => {
    const zeroWidthSpace = String.fromCodePoint(0x200b);
    const fields = { trainingCode: 'DEV', confidentiality: 'PUBLIC' };

    const imported = await upload({ fields: { ...fields, title: `Java${zeroWidthSpace}Script` } });
    const { documentId } = (await imported.json()) as { documentId: string };
    await expect(
      database.prisma.referenceDocument.findUniqueOrThrow({ where: { id: documentId } }),
    ).resolves.toMatchObject({ title: 'JavaScript' });

    const empty = await upload({ fields: { ...fields, title: zeroWidthSpace.repeat(3) } });
    expect(empty.status).toBe(400);
  });

  it('refuses a request without a file, or with two', async () => {
    await expect(upload({ files: [] })).resolves.toHaveProperty('status', 400);
    await expect(upload({ files: [pdf(), pdf()] })).resolves.toHaveProperty('status', 400);
  });

  it('refuses a training the schemas do not know, or a field it does not expect', async () => {
    const fields = { title: 'Doc', trainingCode: 'DEV', confidentiality: 'PUBLIC' };

    await expect(upload({ fields: { ...fields, trainingCode: 'COBOL' } })).resolves.toHaveProperty(
      'status',
      400,
    );
    await expect(upload({ fields: { ...fields, owner: 'OTHER' } })).resolves.toHaveProperty(
      'status',
      400,
    );
    await expect(upload({ fields: { ...fields, title: '   ' } })).resolves.toHaveProperty(
      'status',
      400,
    );
  });

  it('refuses a trainer without a session (401), and a forged request (403)', async () => {
    await expect(upload({ origin: 'http://localhost:5000' })).resolves.toHaveProperty(
      'status',
      403,
    );
    trainer = undefined;
    await expect(upload()).resolves.toHaveProperty('status', 401);
  });

  it('runs one import at a time (429, IMPORT_IN_PROGRESS), then accepts the next one', async () => {
    const { paused, release, hasStarted } = pausedExtractor({
      pageCount: 1,
      pages: [{ page: 1, text: 'Les boucles' }],
    });
    extractor = paused;
    const first = upload();
    await hasStarted;

    const second = await upload();

    expect(second.status).toBe(429);
    await expect(second.json()).resolves.toEqual({
      statusCode: 429,
      errorCode: 'IMPORT_IN_PROGRESS',
    });
    // Refused before multer reads it: a file over the limit gets 429, not 413.
    const tooLarge = new Blob([new Uint8Array(DOCUMENT_LIMITS.maxBytes + 1)]);
    await expect(upload({ files: [tooLarge] })).resolves.toHaveProperty('status', 429);
    release();
    await expect(first).resolves.toHaveProperty('status', 201);
    extractor = FakeDocumentExtractor.withPages('Les boucles');
    await expect(upload()).resolves.toHaveProperty('status', 201);
  });

  it('accepts a new import after a refused one', async () => {
    extractor = new FakeDocumentExtractor('NO_TEXT');
    await expect(upload()).resolves.toHaveProperty('status', 422);

    extractor = FakeDocumentExtractor.withPages('Les boucles');
    await expect(upload()).resolves.toHaveProperty('status', 201);
  });
});

/** Imports a new PDF as the current trainer and answers its id. */
const importDocument = async (fields?: Record<string, string>): Promise<string> => {
  const response = await upload({ fields });
  expect(response.status).toBe(201);
  return ((await response.json()) as { documentId: string }).documentId;
};

const list = async (): Promise<{ documentId: string }[]> => {
  const response = await fetch(`${url}/reference-documents`);
  expect(response.status).toBe(200);
  return (await response.json()) as { documentId: string }[];
};

const deleteDocument = (documentId: string, origin: string = webOrigin) =>
  fetch(`${url}/reference-documents/${documentId}`, { method: 'DELETE', headers: { origin } });

const chunksOf = (documentId: string) =>
  vectorStore.searchReferenceChunks('', { trainingCode: 'DEV', documentId }, 10);

describe('GET /reference-documents', () => {
  it('lists the active documents of the trainings the trainer teaches, most recent first', async () => {
    const older = await importDocument({ title: 'Plus ancien' });
    const newer = await importDocument({ title: 'Plus récent' });
    trainer = BRUNO;
    const ofNet = await importDocument({ trainingCode: 'NET' });
    trainer = ALICE;

    const documents = await list();

    expect(documents[0]).toEqual({
      documentId: newer,
      title: 'Plus récent',
      trainingCode: 'DEV',
      confidentiality: 'PUBLIC',
      pageCount: 2,
      flaggedPages: [],
      createdAt: expect.any(String) as unknown,
    });
    expect(documents.map(({ documentId }) => documentId)).toContain(older);
    // Bruno's training: never shown to Alice.
    expect(documents.map(({ documentId }) => documentId)).not.toContain(ofNet);
  });
});

describe('DELETE /reference-documents/:documentId', () => {
  it('marks the row, then removes the chunks: no longer listed, still cited, reactivated by a reimport', async () => {
    const file = pdf('deleted then reimported');
    const imported = await upload({ files: [file] });
    const { documentId } = (await imported.json()) as { documentId: string };
    const citing = await database.prisma.generation.create({
      data: {
        trainerId: ALICE.trainerId,
        kind: 'TEACHING_METHOD',
        settings: {},
        content: {},
        valid: true,
        attempts: 0,
        remainingErrors: [],
        documentSources: { create: [{ referenceDocumentId: documentId, page: 1 }] },
      },
    });

    const response = await deleteDocument(documentId);

    expect(response.status).toBe(204);
    await expect(chunksOf(documentId)).resolves.toHaveLength(0);
    await expect(
      database.prisma.referenceDocument.findUniqueOrThrow({ where: { id: documentId } }),
    ).resolves.toMatchObject({ deletedAt: expect.any(Date) as unknown });
    expect((await list()).map((document) => document.documentId)).not.toContain(documentId);
    // The generation keeps its source (LLM09).
    await expect(
      database.prisma.generationDocumentSource.findMany({ where: { generationId: citing.id } }),
    ).resolves.toHaveLength(1);

    const reimported = await upload({ files: [file] });
    await expect(reimported.json()).resolves.toMatchObject({ status: 'REACTIVATED', documentId });
    expect((await list()).map((document) => document.documentId)).toContain(documentId);
    await expect(chunksOf(documentId)).resolves.toHaveLength(2);
  });

  it('answers 404 for a document already deleted, unknown, or of a training not taught', async () => {
    const deleted = await importDocument();
    await deleteDocument(deleted);
    trainer = BRUNO;
    const ofNet = await importDocument({ trainingCode: 'NET' });
    trainer = ALICE;

    await expect(deleteDocument(deleted)).resolves.toHaveProperty('status', 404);
    await expect(deleteDocument('3f1c9a2e-5b7d-4e8f-a1c3-d5e7f9b1c3a5')).resolves.toHaveProperty(
      'status',
      404,
    );
    await expect(deleteDocument(ofNet)).resolves.toHaveProperty('status', 404);
    // Bruno's document is untouched.
    await expect(
      vectorStore.searchReferenceChunks('', { trainingCode: 'NET', documentId: ofNet }, 10),
    ).resolves.toHaveLength(2);
    await expect(deleteDocument('not-a-uuid')).resolves.toHaveProperty('status', 400);
  });

  it('refuses a forged request (403) and a trainer without a session (401)', async () => {
    const documentId = await importDocument();

    await expect(deleteDocument(documentId, 'http://localhost:5000')).resolves.toHaveProperty(
      'status',
      403,
    );
    trainer = undefined;
    await expect(deleteDocument(documentId)).resolves.toHaveProperty('status', 401);
    trainer = ALICE;
    await expect(chunksOf(documentId)).resolves.toHaveLength(2);
  });

  it('keeps the document listed when ChromaDB fails, and deletes it on a new attempt', async () => {
    const documentId = await importDocument();
    vi.spyOn(vectorStore, 'removeReferenceDocument').mockRejectedValueOnce(new Error('down'));

    await expect(deleteDocument(documentId)).resolves.toHaveProperty('status', 500);
    expect((await list()).map((document) => document.documentId)).toContain(documentId);

    await expect(deleteDocument(documentId)).resolves.toHaveProperty('status', 204);
    expect((await list()).map((document) => document.documentId)).not.toContain(documentId);
  });

  it('keeps the chunks when the database fails, so the document can still be reimported', async () => {
    const file = pdf('database down');
    const { documentId } = (await (await upload({ files: [file] })).json()) as {
      documentId: string;
    };
    const update = vi
      .spyOn(database.prisma.referenceDocument, 'update')
      .mockRejectedValueOnce(new Error('down'));
    onTestFinished(() => update.mockRestore());

    await expect(deleteDocument(documentId)).resolves.toHaveProperty('status', 500);
    await expect(chunksOf(documentId)).resolves.toHaveLength(2);
    // Still listed with its chunks: a reimport of the same file finds it indexed.
    await expect((await upload({ files: [file] })).json()).resolves.toMatchObject({
      status: 'ALREADY_INDEXED',
      documentId,
    });

    await expect(deleteDocument(documentId)).resolves.toHaveProperty('status', 204);
    await expect(chunksOf(documentId)).resolves.toEqual([]);
  });

  it('hides the document even if its mark cannot be taken back, and a reimport restores it', async () => {
    const file = pdf('both down');
    const { documentId } = (await (await upload({ files: [file] })).json()) as {
      documentId: string;
    };
    vi.spyOn(vectorStore, 'removeReferenceDocument').mockRejectedValueOnce(new Error('down'));
    // The mark is set, then cannot be taken back.
    const documents = database.prisma.referenceDocument;
    const update = documents.update.bind(documents);
    const spy = vi
      .spyOn(documents, 'update')
      .mockImplementationOnce(update)
      .mockRejectedValueOnce(new Error('down'));
    onTestFinished(() => spy.mockRestore());

    await expect(deleteDocument(documentId)).resolves.toHaveProperty('status', 500);
    expect((await list()).map((document) => document.documentId)).not.toContain(documentId);

    await expect((await upload({ files: [file] })).json()).resolves.toMatchObject({
      status: 'REACTIVATED',
      documentId,
    });
    await expect(chunksOf(documentId)).resolves.toHaveLength(2);
  });

  it('waits for the running import (429, IMPORT_IN_PROGRESS)', async () => {
    const documentId = await importDocument();
    const { paused, release, hasStarted } = pausedExtractor({
      pageCount: 1,
      pages: [{ page: 1, text: 'Les boucles' }],
    });
    extractor = paused;
    const running = upload();
    await hasStarted;

    const response = await deleteDocument(documentId);

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      statusCode: 429,
      errorCode: 'IMPORT_IN_PROGRESS',
    });
    release();
    await expect(running).resolves.toHaveProperty('status', 201);
    await expect(deleteDocument(documentId)).resolves.toHaveProperty('status', 204);
  });
});
