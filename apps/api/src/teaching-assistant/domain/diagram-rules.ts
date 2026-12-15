// Diagrams of a generation (ADR-0016): a Mermaid source the web app draws. Mermaid needs a DOM, so
// the API does not parse the whole syntax: it checks what makes a diagram drawable and safe, the
// front shows the source of a diagram it cannot draw. As every rule, the message gives positions,
// never the text the LLM wrote (OWASP LLM01).
import { DIAGRAM_TYPES, MAX_DIAGRAM_LENGTH, type ViolationLocation } from '@tandem/schemas';
import type { GenerationViolation } from './generation-violation.js';

/** A diagram with its position, as `exercise 2 (solution)` or `section 1`. */
export interface LocatedDiagram {
  source: string;
  location: ViolationLocation;
  where: string;
}

export function checkDiagrams(diagrams: readonly LocatedDiagram[]): GenerationViolation[] {
  return diagrams.flatMap(({ source, location, where }) => {
    const problems = diagramProblems(source);
    return problems.length === 0
      ? []
      : [
          {
            rule: 'DIAGRAM_INVALID' as const,
            message: `The diagram of ${where}: ${problems.join(', ')}; fix it or remove it.`,
            location,
          },
        ];
  });
}

function diagramProblems(source: string): string[] {
  const lines = source.trim().split('\n');
  const type = lines[0]!.trim().split(/\s+/)[0]!;
  return [
    ...((DIAGRAM_TYPES as readonly string[]).includes(type)
      ? []
      : [`its first line must start with one of: ${DIAGRAM_TYPES.join(', ')}`]),
    ...(source.length > MAX_DIAGRAM_LENGTH
      ? [`it is longer than ${MAX_DIAGRAM_LENGTH} characters`]
      : []),
    // A directive could change the settings of the drawing; a click line adds a link or a call.
    ...(source.includes('%%{') ? ['it contains a %%{ directive'] : []),
    ...(lines.some((line) => /^click\b/i.test(line.trim())) ? ['it contains a click line'] : []),
  ];
}
