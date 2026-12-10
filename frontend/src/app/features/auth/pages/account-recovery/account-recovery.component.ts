import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-account-recovery',
  standalone: true,
  imports: [ReactiveFormsModule, AuthShellComponent],
  templateUrl: './account-recovery.component.html',
  styleUrl: './account-recovery.component.scss',
})
export class AccountRecoveryComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly userProfileService = inject(UserProfileService);
  private readonly authFlow = inject(AuthFlowService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly userEmail = signal('');
  readonly savedDraftInstitutionalId = signal<string | null>(null);
  readonly isProfileErrorMode = signal(false);
  readonly isLoading = signal(false);
  readonly isSigningOut = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly infoMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
  });

  async ngOnInit(): Promise<void> {
    this.isProfileErrorMode.set(
      this.route.snapshot.queryParamMap.get('reason') === 'profile-error'
    );
    await this.checkExistingProfile();
  }

  async onRetryLookup(): Promise<void> {
    this.isProfileErrorMode.set(false);
    await this.checkExistingProfile();
  }

  async onCreatePendingStudentProfile(): Promise<void> {
    if (this.form.invalid || this.isLoading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.infoMessage.set(null);
    this.isLoading.set(true);

    try {
      const displayName = this.savedDraftInstitutionalId()
        ? undefined
        : this.form.controls.displayName.value.trim();
      if (!this.savedDraftInstitutionalId() && !displayName) {
        this.form.controls.displayName.setErrors({ required: true });
        return;
      }

      await this.authFlow.createPendingStudentProfileForCurrentUser(displayName);
      await this.router.navigate(['/pending-approval']);
    } catch (error) {
      this.errorMessage.set(this.userProfileService.mapFirestoreError(error));
    } finally {
      this.isLoading.set(false);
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

  private async checkExistingProfile(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);

    try {
      const resolution = await this.authFlow.resolveCurrentAccountState({
        reloadUser: true,
      });

      switch (resolution.kind) {
        case 'unauthenticated':
          await this.router.navigate(['/login']);
          break;
        case 'unverified':
          await this.router.navigate(['/verify-email']);
          break;
        case 'profile-ready':
          await this.router.navigateByUrl(resolution.targetRoute);
          break;
        case 'profile-error':
          this.userEmail.set(resolution.user.email ?? '');
          this.isProfileErrorMode.set(true);
          this.errorMessage.set(resolution.message);
          break;
        case 'missing-profile':
          this.userEmail.set(resolution.user.email ?? '');
          try {
            const draft = await this.userProfileService.getStudentRegistrationDraft(
              resolution.user.uid
            );
            if (draft) {
              this.savedDraftInstitutionalId.set(draft.institutionalId);
              this.form.controls.displayName.setValue(draft.displayName);
              await this.authFlow.createPendingStudentProfileForCurrentUser(draft.displayName);
              await this.router.navigate(['/pending-approval']);
              return;
            }
          } catch (error) {
            this.errorMessage.set(this.userProfileService.mapFirestoreError(error));
          }
          if (resolution.user.displayName?.trim() && !this.form.controls.displayName.value) {
            this.form.controls.displayName.setValue(resolution.user.displayName.trim());
          }
          break;
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
