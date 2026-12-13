import {
  CourseMaterialSearchQuerySchema,
  type FoundSection,
  type TrainingCode,
} from '@tandem/schemas';
import type {
  CourseMaterialSearch,
  MaterialSectionQuery,
} from '../application/course-material-search.js';

/** A section the fake can return: the training is how the real search filters. */
export interface SearchableSection extends FoundSection {
  trainingCode: TrainingCode;
}

export const toFoundSection = ({
  materialId,
  version,
  sectionId,
  content,
}: SearchableSection): FoundSection => ({ materialId, version, sectionId, content });

/**
 * The search without the MCP server: the sections of the training, in the order given. It refuses
 * what the server refuses (same schema), but does not rank by meaning nor keep only the current
 * version: the server does, and is tested for it.
 */
export class FakeCourseMaterialSearch implements CourseMaterialSearch {
  constructor(private sections: readonly SearchableSection[]) {}

  /** What the next searches find, for a test that changes it on a running app. */
  replace(sections: readonly SearchableSection[]): void {
    this.sections = sections;
  }

  searchSections(
    { notion, trainingCode }: MaterialSectionQuery,
    limit: number,
  ): Promise<FoundSection[]> {
    try {
      CourseMaterialSearchQuerySchema.parse({ query: notion, trainingCode, limit });
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
    return Promise.resolve(
      this.sections
        .filter((section) => section.trainingCode === trainingCode)
        .slice(0, limit)
        .map(toFoundSection),
    );
  }
}
