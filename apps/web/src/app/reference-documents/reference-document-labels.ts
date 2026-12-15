import type { Confidentiality } from '@tandem/schemas';

/** The confidentiality choices of an import, in the order the trainer reads them. */
export const CONFIDENTIALITY_CHOICES: readonly { value: Confidentiality; label: string }[] = [
  { value: 'PUBLIC', label: 'Public' },
  { value: 'INTERNAL', label: 'Interne' },
  { value: 'CONFIDENTIAL', label: 'Confidentiel' },
];
