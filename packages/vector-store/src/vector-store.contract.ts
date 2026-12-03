// Behaviour every VectorStore must have, run against the fake (npm test) and against ChromaDB
// (npm run test:integration). The fake can only be trusted in other tests because it passes the
// same checks as the real store.
import { beforeAll, describe, expect, it } from 'vitest';
import type { IndexedSection, VectorStore } from './vector-store.js';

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
}
