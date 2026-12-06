import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import {
  UserRole,
  getHomeRouteForRole,
  getStatusRouteForProfile,
} from '../models/user.model';
import { AuthService } from '../services/auth.service';
import { UserProfileService } from '../services/user-profile.service';

export function roleGuard(allowedRoles: readonly UserRole[]): CanActivateFn {
  return async (_route, state) => {
    const authService = inject(AuthService);
    const userProfileService = inject(UserProfileService);
    const router = inject(Router);

    const user = await authService.waitForAuthReady();
    if (!user) {
      return router.createUrlTree(['/login'], {
        queryParams: state.url && state.url !== '/login' ? { redirect: state.url } : undefined,
      });
    }

    if (!user.emailVerified) {
      return router.createUrlTree(['/verify-email']);
    }

    try {
      const profile = await userProfileService.getUserProfile(user.uid);
      if (!profile) {
        return router.createUrlTree(['/account-recovery']);
      }

      if (profile.status !== 'approved') {
        return router.createUrlTree([getStatusRouteForProfile(profile)]);
      }

      if (allowedRoles.includes(profile.role)) {
        return true;
      }

      return router.createUrlTree([getHomeRouteForRole(profile.role)]);
    } catch {
      return router.createUrlTree(['/account-recovery'], {
        queryParams: { reason: 'profile-error' },
      });
    }
  };
}
