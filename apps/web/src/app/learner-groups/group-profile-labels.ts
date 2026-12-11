import type { ExperienceRange, LowMediumHigh, Sector, SoftSkill } from '@tandem/schemas';

// What the trainer reads for each closed value of a profile. A `Record` over the enum: a value
// added to the schema without its label is a compile error, not a blank line.

export const SECTOR_LABELS: Record<Sector, string> = {
  ADMINISTRATION: 'Administration',
  ACCOUNTING_FINANCE: 'Comptabilité, finance',
  COMMERCE_SALES: 'Commerce, vente',
  HOSPITALITY: 'Horeca',
  EDUCATION: 'Enseignement',
  HEALTH_CARE: 'Santé, soins',
  INDUSTRY_LOGISTICS: 'Industrie, logistique',
  CONSTRUCTION: 'Construction',
  IT: 'Informatique',
  ARTS_MEDIA: 'Arts, médias',
  NO_EXPERIENCE: 'Sans expérience',
  OTHER: 'Autres',
};

export const EXPERIENCE_LABELS: Record<ExperienceRange, string> = {
  '0-2': '0 à 2 ans',
  '3-5': '3 à 5 ans',
  '6-10': '6 à 10 ans',
  '11+': '11 ans et plus',
};

export const SOFT_SKILL_LABELS: Record<SoftSkill, string> = {
  ORAL_EXPRESSION: 'Expression orale',
  WRITTEN_EXPRESSION: 'Expression écrite',
  ACTIVE_LISTENING: 'Écoute active',
  ARGUMENTATION: 'Argumentation',
  TEAMWORK: 'Travail en équipe',
  KNOWLEDGE_SHARING: 'Partage de connaissances',
  CONFLICT_MANAGEMENT: 'Gestion des conflits',
  LEADERSHIP: 'Leadership',
  AUTONOMY: 'Autonomie',
  ORGANIZATION: 'Organisation',
  RIGOR: 'Rigueur',
  PROBLEM_SOLVING: 'Résolution de problèmes',
  ANALYTICAL_THINKING: 'Esprit d’analyse',
  CREATIVITY: 'Créativité',
  ADAPTABILITY: 'Adaptabilité',
  CURIOSITY: 'Curiosité',
  STRESS_MANAGEMENT: 'Gestion du stress',
  FEEDBACK_RECEPTIVENESS: 'Ouverture aux retours',
};

export const PARTICIPATION_LABELS: Record<LowMediumHigh, string> = {
  LOW: 'Faible',
  MEDIUM: 'Moyenne',
  HIGH: 'Forte',
};

/** The columns of the level grid, in order. */
export const LEVEL_COLUMNS = [
  { key: '0', label: 'Niveau 0' },
  { key: '1', label: 'Niveau 1' },
  { key: '2', label: 'Niveau 2' },
  { key: '3', label: 'Niveau 3' },
  { key: 'unknown', label: 'Inconnu' },
] as const;
