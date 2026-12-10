// A rule violated by a generation, whatever its kind (ADR-0006). Only `{ rule, location }` is kept
// (`RemainingError` in @tandem/schemas): the message exists for the correction loop.
import type { GenerationViolationRule, ViolationLocation } from '@tandem/schemas';

export interface GenerationViolation {
  rule: GenerationViolationRule;
  location: ViolationLocation;
  /**
   * Sent back to the LLM so it can fix the proposal, outside the <document> frame: positions and
   * values the server knows, never text the LLM wrote (OWASP LLM01). Never stored.
   */
  message: string;
}
