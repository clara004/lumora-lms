import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { getStatusRouteForProfile } from '../../../../core/models/user.model';
import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [ReactiveFormsModule, AuthShellComponent],
  templateUrl: './verify-email.component.html',
  styleUrl: './verify-email.component.scss',
})
export class VerifyEmailComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly userProfileService = inject(UserProfileService);
  private readonly authFlow = inject(AuthFlowService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly userEmail = signal<string>('');
  readonly emailVerified = signal(false);
  readonly needsDisplayName = signal(false);
  readonly isChecking = signal(false);
  readonly isResending = signal(false);
  readonly isSigningOut = signal(false);
  readonly statusMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  readonly nameForm = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
  });

  async ngOnInit(): Promise<void> {
    const user = await this.authService.waitForAuthReady();
    if (!user) {
      await this.router.navigate(['/login']);
      return;
    }

    this.userEmail.set(user.email ?? '');
    if (user.displayName?.trim()) {
      this.nameForm.controls.displayName.setValue(user.displayName.trim());
    }

    if (this.route.snapshot.queryParamMap.get('sendFailed') === '1') {
      this.errorMessage.set(
        'Your account was created, but sending the verification email failed. Click "Resend verification email" below.'
      );
    }

    if (user.emailVerified) {
      this.emailVerified.set(true);
      await this.completeVerifiedProfileSetup();
    }
  }

  async onCheckVerification(): Promise<void> {
    if (this.isChecking()) {
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isChecking.set(true);

    try {
      const reloadedUser = await this.authService.reloadCurrentUser();
      if (!reloadedUser) {
        await this.router.navigate(['/login']);
        return;
      }

      this.userEmail.set(reloadedUser.email ?? '');

      if (!reloadedUser.emailVerified) {
        this.emailVerified.set(false);
        this.statusMessage.set(
          'Your email is not verified yet. Open the verification link in your inbox, then check again.'
        );
        return;
      }

      this.emailVerified.set(true);
      await this.completeVerifiedProfileSetup();
    } catch (error) {
      this.errorMessage.set(this.authService.mapAuthError(error));
    } finally {
      this.isChecking.set(false);
    }
  }

  async onRetryProfileCreation(): Promise<void> {
    if (this.needsDisplayName() && this.nameForm.invalid) {
      this.nameForm.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isChecking.set(true);

    try {
      await this.completeVerifiedProfileSetup();
    } finally {
      this.isChecking.set(false);
    }
  }

  async onResendEmail(): Promise<void> {
    if (this.isResending()) {
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isResending.set(true);

    try {
      await this.authService.resendVerificationEmail();
      this.statusMessage.set(
        'A fresh verification email has been sent. Please check your inbox and spam folder.'
      );
    } catch (error) {
      this.errorMessage.set(this.authService.mapAuthError(error));
    } finally {
      this.isResending.set(false);
    }
  }

  async onSignOut(): Promise<void> {
    this.isSigningOut.set(true);
    try {
      await this.authService.signOut();
      await this.router.navigate(['/login']);
    } finally {
      this.isSigningOut.set(false);
    }
  }

  private async completeVerifiedProfileSetup(): Promise<void> {
    const user = this.authService.currentUser;
    if (!user) {
      await this.router.navigate(['/login']);
      return;
    }

    try {
      const existing = await this.userProfileService.getUserProfile(user.uid);
      if (existing) {
        await this.router.navigateByUrl(getStatusRouteForProfile(existing));
        return;
      }

      const providedName = this.nameForm.controls.displayName.value.trim();
      const draft = await this.userProfileService.getStudentRegistrationDraft(user.uid);
      const effectiveName = providedName || draft?.displayName || user.displayName?.trim() || '';

      if (!effectiveName) {
        this.needsDisplayName.set(true);
        this.statusMessage.set(
          'Your email is verified. Enter your full name to finish creating your pending student profile.'
        );
        return;
      }

      await this.authFlow.createPendingStudentProfileForCurrentUser(effectiveName);
      await this.router.navigate(['/pending-approval']);
    } catch (error) {
      this.errorMessage.set(this.userProfileService.mapFirestoreError(error));
    }
  }
}
