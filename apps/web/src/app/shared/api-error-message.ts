import { HttpErrorResponse } from '@angular/common/http';
import { MAX_SESSION_MONTHS } from '@tandem/schemas/days';
import { REFERENCE_DOCUMENT_MAX_BYTES, REFERENCE_DOCUMENT_MAX_PAGES } from '@tandem/schemas/limits';

const MEGABYTE = 1024 * 1024;

/**
 * What the trainer reads for each closed code of the API (A05): the API never sends a message, the
 * front writes it. An unknown code gets the generic message, never the raw answer.
 */
const MESSAGES: Record<string, string> = {
  GENERATION_IN_PROGRESS:
    'Une génération est déjà en cours pour vous. Attendez qu’elle se termine.',
  // The same code for the trainer's quota and the API's (ADR-0014): no blame on the trainer.
  // « en une heure » is `QUOTA_WINDOW_MS`: a test fails if the window changes.
  GENERATION_QUOTA_REACHED: 'Trop de générations en une heure. Réessayez plus tard.',
  TRAINING_NOT_TAUGHT: 'Vous n’enseignez pas cette formation.',
  GROUP_NOT_FOUND: 'Ce groupe est introuvable.',
  VERSION_CONFLICT:
    'Ce profil a été modifié ailleurs entre-temps, dans un autre onglet par exemple. Rechargez la page pour repartir de la dernière version.',
  TRAINING_CHANGED: 'La formation d’un groupe ne change pas : créez un autre groupe.',
  UNKNOWN_COMPETENCY: 'Une compétence du profil n’existe pas dans le référentiel.',
  END_DATE_OUT_OF_RANGE: `La fin de session doit tomber entre aujourd’hui et dans ${MAX_SESSION_MONTHS} mois.`,
  UNKNOWN_METHOD: 'Une méthode n’existe plus dans le catalogue. Rechargez la page.',
  DOCUMENT_NOT_FOUND: 'Ce document est introuvable.',
  INVALID_SETTINGS:
    'Ces paramètres ne tiennent pas ensemble : la théorie doit tenir dans les journées, et un bloc ou le temps sans pause dans une journée.',
  GENERATION_NOT_PENDING: 'Cette génération a déjà été validée ou rejetée.',
  SOLUTIONS_TO_VERIFY: 'Cochez chaque corrigé avant de valider la fiche.',
  EXERCISE_NOT_FOUND: 'Cet exercice n’existe pas dans la fiche.',
  FRAME_CHANGED: 'Seuls les textes et les durées du plan peuvent être retouchés.',
  NO_EXCERPT: 'Aucun extrait de support ne correspond à cette notion.',
  COURSE_MATERIALS_UNAVAILABLE:
    'Les supports de cours sont inaccessibles pour l’instant. Réessayez plus tard.',
  NO_METHOD: 'Aucune fiche méthode ne convient à ce groupe.',
  LLM_REFUSED: 'Le modèle a refusé cette demande. Reformulez la notion.',
  LLM_TRUNCATED: 'La réponse du modèle est incomplète. Réessayez.',
  LLM_INVALID_OUTPUT: 'La réponse du modèle est inutilisable. Réessayez.',
  LLM_UNAVAILABLE: 'Le modèle est indisponible pour l’instant. Réessayez plus tard.',
  // Import of a PDF: the limits are those of ADR-0005.
  IMPORT_IN_PROGRESS: 'Un autre PDF est en cours d’import. Réessayez dans un moment.',
  NOT_A_PDF: 'Ce fichier n’est pas un PDF.',
  FILE_TOO_LARGE: `Ce PDF dépasse ${REFERENCE_DOCUMENT_MAX_BYTES / MEGABYTE} Mo.`,
  TOO_MANY_PAGES: `Ce PDF dépasse ${REFERENCE_DOCUMENT_MAX_PAGES} pages : découpez-le.`,
  TOO_MUCH_TEXT: 'Ce PDF contient trop de texte : découpez-le.',
  ENCRYPTED: 'Ce PDF est protégé par un mot de passe.',
  COPY_NOT_ALLOWED: 'Ce PDF interdit la copie de son texte.',
  NO_TEXT: 'Aucun texte lisible dans ce PDF (un scan, peut-être).',
  TIMEOUT: 'La lecture de ce PDF a pris trop de temps.',
};

const UNREACHABLE = 'L’API ne répond pas. Vérifiez qu’elle est démarrée.';
const SESSION_EXPIRED = 'Votre session a expiré. Choisissez à nouveau votre formateur.';
const UNEXPECTED = 'Une erreur inattendue est survenue. Réessayez.';

/**
 * `notFound` is what a page says when the API answers 404 for what it loads: the API answers the
 * same for another trainer's group or generation as for a missing one, so nothing is revealed (A01).
 */
export function apiErrorMessage(error: unknown, notFound?: string): string {
  if (!(error instanceof HttpErrorResponse)) return UNEXPECTED;
  if (error.status === 404 && notFound) return notFound;
  if (error.status === 0) return UNREACHABLE;
  if (error.status === 401) return SESSION_EXPIRED;
  const code: unknown = (error.error as { errorCode?: unknown } | null)?.errorCode;
  return typeof code === 'string' && Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : UNEXPECTED;
}
