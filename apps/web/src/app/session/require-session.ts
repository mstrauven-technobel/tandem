import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { TrainerSession } from './trainer-session';

/**
 * Sends to the trainer selection when nobody is signed in, or when the API cannot say (down): the
 * selection page then shows that the API does not answer, rather than a blank page. Comfort only:
 * the API checks the session on every request, whatever the front shows (A01).
 */
export const requireSession: CanActivateFn = async () => {
  const session = inject(TrainerSession);
  const router = inject(Router);
  try {
    if (await session.restore()) return true;
  } catch {
    // The API is down or failed: not a signed-out trainer, but nothing to show here either.
  }
  return router.createUrlTree(['/select-trainer']);
};
