// Teaching method rules (recap, "Règles métier": the card contains the matter, respects the
// duration and never uses an excluded method). Pure functions: no framework, no I/O. As for the
// lesson plan, every violation is returned at once, with positions (2nd step, 1st section), never
// numbers the LLM wrote. A message never quotes text of the LLM (a title, a code): it goes back to
// the LLM outside the <document> frame, where our instructions are (OWASP LLM01).
import type { GenerationSource, TeachingMethodProposal } from '@tandem/schemas';
import { checkDiagrams, type LocatedDiagram } from './diagram-rules.js';
import { checkExerciseCoverage } from './exercise-coverage.js';
import { checkUnknownSources } from './generation-sources.js';
import type { GenerationViolation } from './generation-violation.js';

/** What the proposal is checked against: the request, and what was given to the LLM. */
export interface TeachingMethodConstraints {
  /** Codes of the method cards given to the LLM: it must choose one of them. */
  providedMethodCodes: readonly string[];
  /** Methods the trainer excluded: filtered before the call, checked again after (recap). */
  excludedMethodCodes: readonly string[];
  /** Length of the session asked by the trainer. */
  durationMin: number;
  /** The excerpts given to the LLM, the only sources it may cite. */
  providedSources: readonly GenerationSource[];
  /** The trainer asked for exercises (n° 25): without them, no exercise rule applies. */
  withExercises: boolean;
}

export function checkTeachingMethodProposal(
  proposal: TeachingMethodProposal,
  constraints: TeachingMethodConstraints,
): GenerationViolation[] {
  return [
    ...checkMethod(proposal, constraints),
    ...checkStepDurations(proposal),
    ...checkTotalDuration(proposal, constraints),
    ...checkContent(proposal),
    ...checkJustificationSources(proposal, constraints),
    ...checkSectionSources(proposal, constraints),
    ...checkExercises(proposal, constraints),
    ...checkDiagrams(teachingMethodDiagrams(proposal)),
  ];
}

/** The sources a card cites: its justification, then each section of its matter. */
export function teachingMethodCitedSources(
  card: Pick<TeachingMethodProposal, 'justification' | 'content'>,
): GenerationSource[] {
  return [...card.justification.sources, ...card.content.flatMap((section) => section.sources)];
}

function checkMethod(
  proposal: TeachingMethodProposal,
  constraints: TeachingMethodConstraints,
): GenerationViolation[] {
  // Exclusion first: the trainer's refusal is the clearer message for the correction.
  if (constraints.excludedMethodCodes.includes(proposal.methodCode)) {
    return [
      {
        rule: 'METHOD_EXCLUDED',
        message: `The chosen method is excluded by the trainer; choose one of: ${constraints.providedMethodCodes.join(', ')}.`,
        location: {},
      },
    ];
  }
  if (!constraints.providedMethodCodes.includes(proposal.methodCode)) {
    return [
      {
        rule: 'METHOD_NOT_PROVIDED',
        message: `The chosen method is not one of the method cards you were given; choose one of: ${constraints.providedMethodCodes.join(', ')}.`,
        location: {},
      },
    ];
  }
  return [];
}

/** Without this check, a negative step could make a wrong total look right. */
function checkStepDurations(proposal: TeachingMethodProposal): GenerationViolation[] {
  return proposal.steps.flatMap((step, stepIndex) =>
    Number.isInteger(step.durationMin) && step.durationMin > 0
      ? []
      : [
          {
            rule: 'INVALID_DURATION' as const,
            message: `Step ${stepIndex + 1} lasts ${step.durationMin} min; a duration must be a whole number of minutes above 0.`,
            location: { step: stepIndex + 1 },
          },
        ],
  );
}

function checkTotalDuration(
  proposal: TeachingMethodProposal,
  constraints: TeachingMethodConstraints,
): GenerationViolation[] {
  const total = proposal.steps.reduce((sum, step) => sum + step.durationMin, 0);
  return total === constraints.durationMin
    ? []
    : [
        {
          rule: 'TOTAL_DURATION_MISMATCH',
          message: `The steps last ${total} min in total; the session lasts ${constraints.durationMin} min.`,
          location: {},
        },
      ];
}

/** The card is enough on its own: it must carry the subject matter, not only the method. */
function checkContent(proposal: TeachingMethodProposal): GenerationViolation[] {
  if (proposal.content.length === 0) {
    return [
      {
        rule: 'CONTENT_MISSING',
        message: 'The card has no subject matter; add the content to teach with this method.',
        location: {},
      },
    ];
  }
  return proposal.content.flatMap((section, sectionIndex) =>
    section.text.trim() === ''
      ? [
          {
            rule: 'CONTENT_MISSING' as const,
            message: `Section ${sectionIndex + 1} has no text.`,
            location: { section: sectionIndex + 1 },
          },
        ]
      : [],
  );
}

function checkJustificationSources(
  proposal: TeachingMethodProposal,
  constraints: TeachingMethodConstraints,
): GenerationViolation[] {
  const { sources } = proposal.justification;
  if (sources.length === 0) {
    return [
      {
        rule: 'JUSTIFICATION_SOURCE_MISSING',
        message: 'The justification cites no source; cite the excerpts it relies on.',
        location: {},
      },
    ];
  }
  return checkUnknownSources(sources, constraints.providedSources, {}, 'the justification');
}

function checkSectionSources(
  proposal: TeachingMethodProposal,
  constraints: TeachingMethodConstraints,
): GenerationViolation[] {
  return proposal.content.flatMap((section, sectionIndex) => {
    const location = { section: sectionIndex + 1 };
    return section.sources.length === 0
      ? [
          {
            rule: 'SECTION_SOURCE_MISSING' as const,
            message: `Section ${sectionIndex + 1} cites no source; cite the excerpts it was written from.`,
            location,
          },
        ]
      : checkUnknownSources(
          section.sources,
          constraints.providedSources,
          location,
          `section ${sectionIndex + 1}`,
        );
  });
}

/** Only with `withExercises` (n° 25): without it, no exercise rule applies. */
function checkExercises(
  proposal: TeachingMethodProposal,
  constraints: TeachingMethodConstraints,
): GenerationViolation[] {
  if (!constraints.withExercises) return [];
  return checkExerciseCoverage(proposal.exercises ?? []);
}

/** Every diagram of the card (ADR-0016): the matter's, then the exercises'. */
function teachingMethodDiagrams(proposal: TeachingMethodProposal): LocatedDiagram[] {
  const sectionDiagrams = proposal.content.flatMap((section, sectionIndex) =>
    section.diagram === undefined
      ? []
      : [
          {
            source: section.diagram,
            location: { section: sectionIndex + 1 },
            where: `section ${sectionIndex + 1}`,
          },
        ],
  );
  const exerciseDiagrams = (proposal.exercises ?? []).flatMap((exercise, exerciseIndex) => {
    const location = { exercise: exerciseIndex + 1 };
    return [
      ...(exercise.statementDiagram === undefined
        ? []
        : [
            {
              source: exercise.statementDiagram,
              location,
              where: `exercise ${exerciseIndex + 1} (statement)`,
            },
          ]),
      ...(exercise.solutionDiagram === undefined
        ? []
        : [
            {
              source: exercise.solutionDiagram,
              location,
              where: `exercise ${exerciseIndex + 1} (solution)`,
            },
          ]),
    ];
  });
  return [...sectionDiagrams, ...exerciseDiagrams];
}
