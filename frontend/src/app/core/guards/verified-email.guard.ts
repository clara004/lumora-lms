import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';

export const verifiedEmailGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  let user = await authService.waitForAuthReady();
  if (!user) {
    return router.createUrlTree(['/login'], {
      queryParams: state.url && state.url !== '/login' ? { redirect: state.url } : undefined,
    });
  }

  if (!user.emailVerified) {
    try {
      user = await authService.reloadCurrentUser();
    } catch {
      return router.createUrlTree(['/verify-email']);
    }
  }

  if (!user || !user.emailVerified) {
    return router.createUrlTree(['/verify-email']);
  }

  return true;
};
