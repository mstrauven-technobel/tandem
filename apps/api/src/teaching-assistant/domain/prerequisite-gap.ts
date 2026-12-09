// A prerequisite that some learners of the group do not have (CA8). Only the type for now: the
// prompt receives the gaps; their detection (which level counts as acquired) comes with its own
// increment, once that threshold is decided.
import type { CompetencyCode } from '@tandem/schemas';

export interface PrerequisiteGap {
  competencyCode: CompetencyCode;
  /** How many learners lack it: a count, never who (aggregated data, ADR-0003). */
  learnerCount: number;
}
