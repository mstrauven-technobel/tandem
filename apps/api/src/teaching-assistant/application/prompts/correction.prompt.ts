// What the LLM is told when its proposal breaks a rule, whatever the kind of generation (ADR-0006).
// In French, as the other prompts. Never logged (llm.md).

export const CORRECTION_HEADING = `# Correction demandée
Ta proposition précédente, ci-dessous, enfreint les règles listées. Corrige-les toutes et renvoie la proposition complète, au même format. Garde ce qui était correct.`;

export const VIOLATIONS_HEADING = '# Règles enfreintes';
