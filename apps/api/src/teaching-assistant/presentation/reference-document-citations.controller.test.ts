// GET /reference-documents/:documentId/citations through the real API, with a temporary database:
// the documents and the generations are written directly, no import is needed.
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@tandem/db';
import type { ReferenceDocumentCitations, TrainerIdentity } from '@tandem/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from '../../testing/temporary-database.js';
import { startTestApp } from '../../testing/test-app.js';

let database: TemporaryDatabase;
let prisma: PrismaClient;
let app: INestApplication;
let url: string;
let alice: TrainerIdentity;
let bruno: TrainerIdentity;
let trainer: TrainerIdentity;

const document = (trainingCode: string, deletedAt: Date | null = null) =>
  prisma.referenceDocument.create({
    data: {
      trainingCode,
      title: 'Documentation officielle',
      fingerprint: crypto.randomUUID(),
      pageCount: 3,
      flaggedPages: [],
      owner: 'TECHNOBEL',
      confidentiality: 'PUBLIC',
      deletedAt,
    },
  });

const citingGeneration = (
  trainerId: string,
  documentId: string,
  status: 'PENDING_VALIDATION' | 'REJECTED' = 'PENDING_VALIDATION',
) =>
  prisma.generation.create({
    data: {
      trainerId,
      kind: 'TEACHING_METHOD',
      status,
      settings: { trainingCode: 'DEV', notion: 'La boucle while', durationMin: 30 },
      content: {},
      // A rejected generation has its cache key emptied (CHECK of ADR-0006).
      cacheKey: status === 'REJECTED' ? null : crypto.randomUUID(),
      valid: true,
      attempts: 0,
      remainingErrors: [],
      reviewNotes: [],
      documentSources: { create: [{ referenceDocumentId: documentId, page: 1 }] },
    },
  });

const citations = (documentId: string) =>
  fetch(`${url}/reference-documents/${documentId}/citations`);

beforeAll(async () => {
  database = createTemporaryDatabase();
  ({ prisma } = database);
  await prisma.training.createMany({
    data: [
      { code: 'DEV', label: 'Développeur' },
      { code: 'NET', label: 'Technicien réseau' },
    ],
  });
  const create = async (displayName: string): Promise<TrainerIdentity> => {
    const { id } = await prisma.trainer.create({
      data: {
        displayName,
        maxTheoryBlockMin: 45,
        dayLengthMin: 420,
        breakEveryMin: 90,
        trainings: { create: [{ trainingCode: 'DEV' }] },
      },
    });
    return { trainerId: id, displayName };
  };
  // Both teach DEV.
  alice = await create('Alice Martin');
  bruno = await create('Bruno Lambert');
  trainer = alice;
  ({ app, url } = await startTestApp({
    prisma,
    identityProvider: { identify: () => Promise.resolve(trainer) },
  }));
});

afterAll(async () => {
  await app.close();
  await database.remove();
});

describe('GET /reference-documents/:documentId/citations', () => {
  it("shows the trainer's own generations, and only the number of the others'", async () => {
    const { id: documentId } = await document('DEV');
    const own = await citingGeneration(alice.trainerId, documentId);
    await citingGeneration(alice.trainerId, documentId, 'REJECTED');
    await citingGeneration(bruno.trainerId, documentId);
    await citingGeneration(bruno.trainerId, documentId);
    // Cites another document: not counted.
    await citingGeneration(bruno.trainerId, (await document('DEV')).id);

    const response = await citations(documentId);

    expect(response.status).toBe(200);
    const body = (await response.json()) as ReferenceDocumentCitations;
    expect(body.generations).toHaveLength(1);
    expect(body.generations[0]).toMatchObject({
      generationId: own.id,
      kind: 'TEACHING_METHOD',
      notion: 'La boucle while',
    });
    expect(body.otherTrainerCount).toBe(2);
  });

  it('answers empty lists for a document no generation cites', async () => {
    const { id: documentId } = await document('DEV');

    await expect((await citations(documentId)).json()).resolves.toEqual({
      generations: [],
      otherTrainerCount: 0,
    });
  });

  it('answers 404 for a document withdrawn, unknown, or of a training not taught', async () => {
    const withdrawn = await document('DEV', new Date());
    const ofNet = await document('NET');
    await citingGeneration(bruno.trainerId, ofNet.id);

    await expect(citations(withdrawn.id)).resolves.toHaveProperty('status', 404);
    await expect(citations('3f1c9a2e-5b7d-4e8f-a1c3-d5e7f9b1c3a5')).resolves.toHaveProperty(
      'status',
      404,
    );
    await expect(citations(ofNet.id)).resolves.toHaveProperty('status', 404);
    await expect(citations('not-a-uuid')).resolves.toHaveProperty('status', 400);
  });
});
