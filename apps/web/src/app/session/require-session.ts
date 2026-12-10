import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { TrainerSession } from './trainer-session';

/**
 * Sends to the trainer selection when nobody is signed in. Comfort only: the API checks the
 * session on every request, whatever the front shows (A01).
 */
export const requireSession: CanActivateFn = async () => {
  const session = inject(TrainerSession);
  const router = inject(Router);
  return (await session.restore()) ? true : router.createUrlTree(['/select-trainer']);
};
