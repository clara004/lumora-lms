import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthFlowService } from '../services/auth-flow.service';

export const guestGuard: CanActivateFn = async (route) => {
  const authFlow = inject(AuthFlowService);
  const router = inject(Router);

  const preferredRedirect = route.queryParamMap.get('redirect');
  const resolution = await authFlow.resolveCurrentAccountState({
    preferredRedirect,
  });

  switch (resolution.kind) {
    case 'unauthenticated':
      return true;
    case 'unverified':
      return router.createUrlTree(['/verify-email']);
    case 'missing-profile':
      return router.createUrlTree(['/account-recovery']);
    case 'profile-error':
      return router.createUrlTree(['/account-recovery'], {
        queryParams: { reason: 'profile-error' },
      });
    case 'profile-ready':
      return router.createUrlTree([resolution.targetRoute]);
  }
};
