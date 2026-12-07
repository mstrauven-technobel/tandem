// Behaviour every VectorStore must have, run against the fake (npm test) and against ChromaDB
// (npm run test:integration). The fake can only be trusted in other tests because it passes the
// same checks as the real store.
import { beforeAll, describe, expect, it } from 'vitest';
import type { TeachingMethod } from '@tandem/schemas';
import type { IndexedReferenceChunk, IndexedSection, VectorStore } from './vector-store.js';

// Short sections in the style of the seed materials (data/course-materials). The questions below
// share words with the right section, so the fake (shared words) and ChromaDB (meaning) agree.
const whileLoop: IndexedSection = {
  materialId: 'dev-loops',
  materialTitle: 'Les boucles en JavaScript',
  version: 1,
  sectionId: 'concept-while-loop',
  sectionTitle: 'La boucle while',
  kind: 'CONCEPT',
  trainingCode: 'DEV',
  module: 'Algorithmique',
  competencyCodes: ['DEV-LOOPS'],
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  content:
    'La boucle while répète son bloc tant que la condition est vraie. Le bloc doit faire évoluer la condition, sinon la boucle ne s’arrête jamais.',
};

const ifStatement: IndexedSection = {
  materialId: 'dev-conditions',
  materialTitle: 'Les conditions en JavaScript',
  version: 1,
  sectionId: 'concept-if',
  sectionTitle: 'L’instruction if',
  kind: 'CONCEPT',
  trainingCode: 'DEV',
  module: 'Bases de JavaScript',
  competencyCodes: ['DEV-CONDITIONS'],
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  content:
    'Le bloc if s’exécute seulement si sa condition est vraie ; sinon, le bloc else prend le relais.',
};

const nativeVlan: IndexedSection = {
  materialId: 'net-vlan',
  materialTitle: 'Segmenter un réseau avec des VLAN',
  version: 1,
  sectionId: 'pitfall-native-vlan',
  sectionTitle: 'VLAN natif différent aux deux extrémités',
  kind: 'PITFALL',
  trainingCode: 'NET',
  module: 'Commutation',
  competencyCodes: ['NET-VLAN'],
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  content:
    'Le VLAN natif circule sans étiquette sur le trunk 802.1Q : il doit être identique aux deux extrémités du lien.',
};

// No competency: ChromaDB refuses an empty array, so the key is left out (ADR-0004).
const dailyQuiz: IndexedSection = {
  materialId: 'dev-review',
  materialTitle: 'Révisions de la semaine',
  version: 1,
  sectionId: 'quiz-friday',
  sectionTitle: 'Quiz du vendredi',
  kind: 'EXERCISE',
  trainingCode: 'DEV',
  module: 'Révisions',
  competencyCodes: [],
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  content: 'Le quiz du vendredi reprend les notions vues pendant la semaine, sans note.',
};

const loopQuestion = 'Comment éviter une boucle infinie ?';

/** A teaching method card: only what the search reads changes from one card to another. */
const teachingMethod = (
  code: string,
  name: string,
  principle: string,
  goals: TeachingMethod['goals'],
  suitedFor: TeachingMethod['suitedFor'],
): TeachingMethod => ({
  code,
  name,
  principle,
  goals,
  suitedFor,
  steps: [{ description: 'Déroulé', durationMin: 10 }],
  typicalDurationMin: { min: 10, max: 30 },
  materials: [],
  variants: [],
  guidedVersion: { steps: [{ description: 'Déroulé guidé', durationMin: 10 }], pitfalls: [] },
  source: { reference: 'Référence de test' },
});

const liveCoding = teachingMethod(
  'LIVE_CODING',
  'Live coding',
  'Le formateur écrit le code devant le groupe en expliquant chaque étape.',
  ['INTRODUCE_NOTION'],
  {
    participation: ['LOW', 'MEDIUM', 'HIGH'],
    groupSize: { min: 5, max: 20 },
    heterogeneity: ['LOW', 'MEDIUM'],
  },
);
const retrievalQuiz = teachingMethod(
  'RETRIEVAL_QUIZ',
  'Quiz de rappel',
  'Quelques questions courtes, sans note, sur ce qui a été vu la veille.',
  ['REVIEW'],
  {
    participation: ['LOW', 'MEDIUM'],
    groupSize: { min: 5, max: 25 },
    heterogeneity: ['LOW', 'MEDIUM', 'HIGH'],
  },
);
const pairProgramming = teachingMethod(
  'PAIR_PROGRAMMING',
  'Programmation en binôme',
  'Deux apprenants codent ensemble sur un seul poste et échangent les rôles régulièrement.',
  ['PRACTICE', 'ENGAGE_PASSIVE_GROUP'],
  {
    participation: ['LOW', 'MEDIUM'],
    groupSize: { min: 4, max: 16 },
    heterogeneity: ['MEDIUM', 'HIGH'],
  },
);

const passiveGroupQuestion = 'Comment faire participer un groupe passif qui doit pratiquer ?';

/** A chunk of an imported document: only what the search reads changes from one to another. */
const referenceChunk = (
  documentId: string,
  documentTitle: string,
  page: number,
  content: string,
  overrides: Partial<IndexedReferenceChunk> = {},
): IndexedReferenceChunk => ({
  documentId,
  documentTitle,
  page,
  index: 0,
  flagged: false,
  trainingCode: 'DEV',
  owner: 'TECHNOBEL',
  confidentiality: 'INTERNAL',
  content,
  ...overrides,
});

const jsLoops = referenceChunk(
  'doc-js',
  'Documentation JavaScript',
  3,
  'Une boucle while répète son bloc tant que la condition est vraie. Pour éviter une boucle infinie, le bloc doit modifier la condition.',
);
const jsArrays = referenceChunk(
  'doc-js',
  'Documentation JavaScript',
  7,
  'La méthode map crée un nouveau tableau en appliquant une fonction à chaque élément du tableau.',
  { flagged: true },
);
const styleGuide = referenceChunk(
  'doc-style',
  'Guide de style',
  2,
  'Nommez les variables avec des mots complets et évitez les abréviations.',
);
const switchingGuide = referenceChunk(
  'doc-net',
  'Guide de commutation',
  1,
  'Une boucle de commutation apparaît quand deux liens relient les mêmes commutateurs sans Spanning Tree.',
  { trainingCode: 'NET' },
);

const arrayQuestion = 'Comment créer un nouveau tableau avec map ?';

export function describeVectorStoreContract(createStore: () => Promise<VectorStore>): void {
  let store: VectorStore;

  beforeAll(async () => {
    store = await createStore();
    await store.indexSections([whileLoop, ifStatement, nativeVlan, dailyQuiz]);
  }, 60_000);

  describe('VectorStore contract', () => {
    it('finds the section that answers the question first', async () => {
      const results = await store.searchSections(loopQuestion, { trainingCode: 'DEV' }, 2);

      expect(results[0]).toMatchObject({
        materialId: 'dev-loops',
        version: 1,
        sectionId: 'concept-while-loop',
        kind: 'CONCEPT',
        content: whileLoop.content,
      });
    });

    it('returns the results best first, within the limit', async () => {
      const results = await store.searchSections(loopQuestion, { trainingCode: 'DEV' }, 1);
      const both = await store.searchSections(loopQuestion, { trainingCode: 'DEV' }, 2);

      expect(results).toHaveLength(1);
      expect(both).toHaveLength(2);
      expect(both[0]!.score).toBeGreaterThanOrEqual(both[1]!.score);
    });

    it('never returns a section of another training', async () => {
      const results = await store.searchSections(loopQuestion, { trainingCode: 'NET' }, 10);

      expect(results.map((result) => result.materialId)).toEqual(['net-vlan']);
    });

    it('filters by module', async () => {
      const results = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', module: 'Bases de JavaScript' },
        10,
      );

      expect(results.map((result) => result.sectionId)).toEqual(['concept-if']);
    });

    it('filters by a single competency', async () => {
      const results = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', competencyCodes: ['DEV-CONDITIONS'] },
        10,
      );

      expect(results.map((result) => result.sectionId)).toEqual(['concept-if']);
    });

    it('keeps the sections that cover one of the requested competencies', async () => {
      const results = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', competencyCodes: ['DEV-CONDITIONS', 'DEV-ARRAYS'] },
        10,
      );

      expect(results.map((result) => result.sectionId)).toEqual(['concept-if']);
    });

    it('ignores an empty competency filter', async () => {
      const results = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', competencyCodes: [] },
        10,
      );

      expect(results).toHaveLength(3);
    });

    it('indexes a section without competency, left out by a competency filter', async () => {
      const unfiltered = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', module: 'Révisions' },
        10,
      );
      const filtered = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', module: 'Révisions', competencyCodes: ['DEV-LOOPS'] },
        10,
      );

      expect(unfiltered.map((result) => result.sectionId)).toEqual(['quiz-friday']);
      expect(filtered).toEqual([]);
    });

    it('accepts an empty list of sections', async () => {
      await expect(store.indexSections([])).resolves.toBeUndefined();
    });

    it('replaces a section indexed again under the same version', async () => {
      const content = 'La boucle while teste sa condition avant chaque tour.';
      await store.indexSections([{ ...whileLoop, content }]);

      const results = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', module: 'Algorithmique' },
        10,
      );

      expect(results.map((result) => result.content)).toEqual([content]);
    });

    // Last test on purpose, in its own module: it adds sections the earlier tests would count.
    it('keeps only the chosen version of a material', async () => {
      const versioned = { ...whileLoop, materialId: 'dev-versions', module: 'Versions' };
      await store.indexSections([
        versioned,
        { ...versioned, version: 2 },
        { ...versioned, version: 3 },
      ]);
      await store.removeOtherVersions('dev-versions', 2);

      const results = await store.searchSections(
        loopQuestion,
        { trainingCode: 'DEV', module: 'Versions' },
        10,
      );

      expect(results.map((result) => result.version)).toEqual([2]);
    });
  });

  describe('VectorStore contract: teaching methods', () => {
    beforeAll(async () => {
      await store.replaceTeachingMethods([liveCoding, retrievalQuiz, pairProgramming]);
    }, 60_000);

    const codes = (results: { method: TeachingMethod }[]): string[] =>
      results.map((result) => result.method.code).sort();

    it('finds the card that fits the goal and the audience first', async () => {
      const results = await store.searchTeachingMethods(
        passiveGroupQuestion,
        { participation: 'LOW', heterogeneity: 'HIGH' },
        3,
      );

      expect(results[0]!.method.code).toBe('PAIR_PROGRAMMING');
    });

    it('returns the whole card, as indexed', async () => {
      const [result] = await store.searchTeachingMethods(
        passiveGroupQuestion,
        { goal: 'PRACTICE' },
        1,
      );

      expect(result!.method).toEqual(pairProgramming);
    });

    it('filters by goal', async () => {
      const results = await store.searchTeachingMethods(
        passiveGroupQuestion,
        { goal: 'REVIEW' },
        10,
      );

      expect(codes(results)).toEqual(['RETRIEVAL_QUIZ']);
    });

    it('keeps the cards whose group size range includes the group', async () => {
      const results = await store.searchTeachingMethods(
        passiveGroupQuestion,
        { groupSize: 18 },
        10,
      );

      expect(codes(results)).toEqual(['LIVE_CODING', 'RETRIEVAL_QUIZ']);
    });

    it('applies no filter when no criterion is given', async () => {
      const results = await store.searchTeachingMethods(passiveGroupQuestion, {}, 10);

      expect(codes(results)).toEqual(['LIVE_CODING', 'PAIR_PROGRAMMING', 'RETRIEVAL_QUIZ']);
    });

    // Last on purpose: it changes the indexed cards.
    it('removes the cards left out of the catalogue', async () => {
      await store.replaceTeachingMethods([liveCoding, retrievalQuiz]);

      const results = await store.searchTeachingMethods(passiveGroupQuestion, {}, 10);

      expect(codes(results)).toEqual(['LIVE_CODING', 'RETRIEVAL_QUIZ']);
    });
  });

  describe('VectorStore contract: reference documents', () => {
    beforeAll(async () => {
      await store.indexReferenceChunks([jsLoops, jsArrays, styleGuide, switchingGuide]);
    }, 60_000);

    it('finds the chunk that answers the question first, with its document and page', async () => {
      const results = await store.searchReferenceChunks(loopQuestion, { trainingCode: 'DEV' }, 3);

      expect(results[0]).toMatchObject({
        documentId: 'doc-js',
        page: 3,
        flagged: false,
        content: jsLoops.content,
      });
    });

    it('returns whether a suspicious phrase was found on the page', async () => {
      const [result] = await store.searchReferenceChunks(
        arrayQuestion,
        { trainingCode: 'DEV', documentId: 'doc-js' },
        1,
      );

      expect(result).toMatchObject({ page: 7, flagged: true });
    });

    it('never returns a chunk of another training', async () => {
      const results = await store.searchReferenceChunks(loopQuestion, { trainingCode: 'NET' }, 10);

      expect(results.map((result) => result.documentId)).toEqual(['doc-net']);
    });

    it('filters by document', async () => {
      const results = await store.searchReferenceChunks(
        loopQuestion,
        { trainingCode: 'DEV', documentId: 'doc-style' },
        10,
      );

      expect(results.map((result) => result.documentId)).toEqual(['doc-style']);
    });

    it('accepts an empty list of chunks', async () => {
      await expect(store.indexReferenceChunks([])).resolves.toBeUndefined();
    });

    it('indexes a document longer than one batch, every chunk of it', async () => {
      const chunks = Array.from({ length: 70 }, (_, index) =>
        referenceChunk('doc-long', 'Long document', index + 1, `Page ${index + 1} : les boucles.`),
      );
      await store.indexReferenceChunks(chunks);
      try {
        const results = await store.searchReferenceChunks(
          loopQuestion,
          { trainingCode: 'DEV', documentId: 'doc-long' },
          100,
        );

        expect(results).toHaveLength(70);
      } finally {
        // Out of the way of the next tests, which search the whole training, even on a failure.
        await store.removeReferenceDocument('doc-long');
      }
    });

    it('replaces a chunk indexed again under the same id', async () => {
      const content = 'La boucle while teste sa condition avant chaque tour.';
      await store.indexReferenceChunks([{ ...jsLoops, content }]);

      const results = await store.searchReferenceChunks(
        loopQuestion,
        { trainingCode: 'DEV', documentId: 'doc-js' },
        10,
      );

      expect(results.map((result) => result.content).sort()).toEqual(
        [content, jsArrays.content].sort(),
      );
    });

    // Last on purpose: it removes chunks the earlier tests search.
    it('removes every chunk of a document, and only of that one', async () => {
      await store.removeReferenceDocument('doc-js');

      const results = await store.searchReferenceChunks(loopQuestion, { trainingCode: 'DEV' }, 10);

      expect(results.map((result) => result.documentId)).toEqual(['doc-style']);
    });
  });
}
