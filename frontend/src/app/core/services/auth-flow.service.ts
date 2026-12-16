import { Injectable, inject } from '@angular/core';
import { User } from '@angular/fire/auth';

import {
  UserProfile,
  getHomeRouteForRole,
  getStatusRouteForProfile,
} from '../models/user.model';
import { AuthService } from './auth.service';
import { UserProfileService } from './user-profile.service';

export type AccountResolution =
  | { kind: 'unauthenticated' }
  | { kind: 'unverified'; user: User }
  | { kind: 'missing-profile'; user: User }
  | { kind: 'profile-error'; user: User; message: string }
  | {
      kind: 'profile-ready';
      user: User;
      profile: UserProfile;
      targetRoute: string;
    };

@Injectable({
  providedIn: 'root',
})
export class AuthFlowService {
  private readonly authService = inject(AuthService);
  private readonly userProfileService = inject(UserProfileService);

  /**
   * Resolves the authoritative authentication + Firestore profile state for the current user.
   */
  async resolveCurrentAccountState(options?: {
    reloadUser?: boolean;
    preferredRedirect?: string | null;
  }): Promise<AccountResolution> {
    const user = options?.reloadUser
      ? await this.authService.reloadCurrentUser()
      : await this.authService.waitForAuthReady();

    if (!user) {
      return { kind: 'unauthenticated' };
    }

    if (!user.emailVerified) {
      return { kind: 'unverified', user };
    }

    try {
      const profile = await this.userProfileService.getUserProfile(user.uid);
      if (!profile) {
        return { kind: 'missing-profile', user };
      }

      const targetRoute = this.resolveApprovedRedirect(
        profile,
        options?.preferredRedirect ?? null
      );

      return {
        kind: 'profile-ready',
        user,
        profile,
        targetRoute,
      };
    } catch (error) {
      return {
        kind: 'profile-error',
        user,
        message: this.userProfileService.mapFirestoreError(error),
      };
    }
  }

  /**
   * Creates the pending student or instructor Firestore profile only after confirming emailVerified === true.
   */
  async createPendingStudentProfileForCurrentUser(
    displayNameOverride?: string
  ): Promise<UserProfile> {
    const user = await this.authService.reloadCurrentUser();
    if (!user) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    if (!user.emailVerified) {
      throw new Error('Please verify your email address before creating your profile.');
    }

    if (!user.email) {
      throw new Error('Your authentication account does not have an email address.');
    }

    const displayName = (displayNameOverride ?? user.displayName ?? '').trim();
    const registrationDraft = await this.userProfileService.getStudentRegistrationDraft(
      user.uid
    );
    if (registrationDraft && registrationDraft.email !== user.email) {
      throw new Error('Registration email does not match the verified account.');
    }
    const finalDisplayName = registrationDraft?.displayName ?? displayName;
    if (!finalDisplayName) {
      throw new Error('Please provide your full name to finish setting up your student profile.');
    }

    return this.userProfileService.createPendingStudentProfile({
      uid: user.uid,
      email: user.email,
      displayName: finalDisplayName,
      role: registrationDraft?.role ?? 'student',
      institutionalId: registrationDraft?.institutionalId ?? null,
      registrationPolicyAcceptedAt: registrationDraft?.policyAcceptedAt ?? null,
    }, registrationDraft);
  }

  sanitizeInternalRedirect(redirectUrl: string | null | undefined): string | null {
    if (!redirectUrl) {
      return null;
    }

    const trimmed = redirectUrl.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
      return null;
    }

    if (trimmed === '/login' || trimmed === '/register') {
      return null;
    }

    return trimmed;
  }

  private resolveApprovedRedirect(
    profile: UserProfile,
    preferredRedirect: string | null
  ): string {
    if (profile.status !== 'approved') {
      return getStatusRouteForProfile(profile);
    }

    const safeRedirect = this.sanitizeInternalRedirect(preferredRedirect);
    return safeRedirect ?? getHomeRouteForRole(profile.role);
  }
}
