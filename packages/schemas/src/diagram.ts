// Diagrams in the generations (ADR-0016): a Mermaid source written by the LLM, drawn by the web
// app only. As for the other proposals, Zod checks the SHAPE; the type, the length and the
// forbidden lines are a domain rule (`checkDiagrams`), corrected in the loop.
import { z } from 'zod';

/** The diagram types the LLM may write: the first word of the source. Closed list. */
export const DIAGRAM_TYPES = [
  'flowchart',
  'sequenceDiagram',
  'classDiagram',
  'stateDiagram-v2',
  'erDiagram',
] as const;
export type DiagramType = (typeof DIAGRAM_TYPES)[number];

/** Long enough for a diagram of a session, short enough to stay readable (OWASP LLM10). */
export const MAX_DIAGRAM_LENGTH = 2000;

/** The description reaches the LLM with the structured output: it backs the prompt. */
export const DiagramSourceSchema = z
  .string()
  .describe(
    `Source Mermaid seule, sans balises, commençant par un de ces types : ${DIAGRAM_TYPES.join(', ')}`,
  );
