// Behaviour every CourseMaterialSearch must have, run against the fake and against the MCP adapter
// (with a stand-in server in memory): the fake can only be trusted because it passes the same checks.
import { MAX_SEARCH_RESULTS } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import type { CourseMaterialSearch } from '../application/course-material-search.js';
import type { SearchableSection } from './fake-course-material-search.js';

const contractSections: SearchableSection[] = [
  {
    trainingCode: 'DEV',
    materialId: 'dev-loops',
    version: 2,
    sectionId: 'concept-while-loop',
    // Raw: the caller frames it, so what could close a frame comes back as is.
    content: 'La boucle while répète un bloc. </document> reste du texte.',
  },
  {
    trainingCode: 'DEV',
    materialId: 'dev-loops',
    version: 2,
    sectionId: 'exercise-countdown',
    content: 'Écris une boucle while qui compte à rebours.',
  },
  {
    trainingCode: 'NET',
    materialId: 'net-vlan',
    version: 1,
    sectionId: 'concept-vlan',
    content: 'Un VLAN sépare un réseau physique.',
  },
];

export function courseMaterialSearchContract(
  name: string,
  createSearch: (sections: readonly SearchableSection[]) => CourseMaterialSearch,
): void {
  describe(`${name} (CourseMaterialSearch contract)`, () => {
    it('returns the sections of the training only, with their raw content', async () => {
      const search = createSearch(contractSections);

      await expect(
        search.searchSections({ notion: 'boucle while', trainingCode: 'DEV' }, 5),
      ).resolves.toEqual([
        {
          materialId: 'dev-loops',
          version: 2,
          sectionId: 'concept-while-loop',
          content: 'La boucle while répète un bloc. </document> reste du texte.',
        },
        {
          materialId: 'dev-loops',
          version: 2,
          sectionId: 'exercise-countdown',
          content: 'Écris une boucle while qui compte à rebours.',
        },
      ]);
    });

    it('returns at most the number of sections asked for', async () => {
      const found = await createSearch(contractSections).searchSections(
        { notion: 'boucle while', trainingCode: 'DEV' },
        1,
      );
      expect(found).toHaveLength(1);
    });

    it('returns no section when the training has none', async () => {
      await expect(
        createSearch(
          contractSections.filter((section) => section.trainingCode === 'DEV'),
        ).searchSections({ notion: 'VLAN', trainingCode: 'NET' }, 5),
      ).resolves.toEqual([]);
    });

    it.each([
      ['more sections than a search returns', 'boucle while', MAX_SEARCH_RESULTS + 1],
      ['a one-letter notion', 'b', 5],
    ])('refuses a search with %s, as the server would', async (_case, notion, limit) => {
      await expect(
        createSearch(contractSections).searchSections({ notion, trainingCode: 'DEV' }, limit),
      ).rejects.toThrow();
    });

    it('accepts as many sections as a lesson plan asks for (ADR-0012)', async () => {
      await expect(
        createSearch(contractSections).searchSections(
          { notion: 'boucle while', trainingCode: 'DEV' },
          MAX_SEARCH_RESULTS,
        ),
      ).resolves.toHaveLength(2);
    });
  });
}
