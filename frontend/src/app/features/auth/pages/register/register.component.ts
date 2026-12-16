import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { User } from '@angular/fire/auth';

import { RegistrationRole } from '../../../../core/models/user.model';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

function trimmedRequiredValidator(maxLength: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = typeof control.value === 'string' ? control.value.trim() : '';
    if (!value) {
      return { required: true };
    }
    if (value.length > maxLength) {
      return { maxlength: { requiredLength: maxLength, actualLength: value.length } };
    }
    return null;
  };
}

function passwordMatchValidator(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  if (!password || !confirmPassword) {
    return null;
  }
  return password === confirmPassword ? null : { passwordMismatch: true };
}

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthShellComponent],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly userProfileService = inject(UserProfileService);
  private readonly authFlow = inject(AuthFlowService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly selectedRole = signal<RegistrationRole>('student');
  readonly isInstructorRole = computed(() => this.selectedRole() === 'instructor');
  readonly showPassword = signal(false);
  readonly showConfirmPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      displayName: ['', [trimmedRequiredValidator(100)]],
      email: ['', [Validators.required, Validators.email]],
      institutionalId: ['', [trimmedRequiredValidator(100)]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
      policyAccepted: [false, [Validators.requiredTrue]],
    },
    { validators: [passwordMatchValidator] }
  );

  ngOnInit(): void {
    const requestedRole = this.route.snapshot.queryParamMap.get('role');
    if (requestedRole === 'instructor' || requestedRole === 'student') {
      this.selectedRole.set(requestedRole);
    }
  }

  setRole(role: RegistrationRole): void {
    this.selectedRole.set(role);
    this.errorMessage.set(null);
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((current) => !current);
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword.update((current) => !current);
  }

  hasFieldError(
    controlName: 'displayName' | 'email' | 'institutionalId' | 'password' | 'confirmPassword'
  ): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.dirty || control.touched);
  }

  hasPasswordMismatch(): boolean {
    const confirmControl = this.form.controls.confirmPassword;
    return (
      this.form.hasError('passwordMismatch') &&
      (confirmControl.dirty || confirmControl.touched)
    );
  }

  get passwordStrength(): { label: string; level: number } {
    const password = this.form.controls.password.value;
    if (!password) {
      return { label: 'Enter a password', level: 0 };
    }
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[a-z]/.test(password)) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    if (score >= 5) return { label: `Strong (${password.length} characters)`, level: 4 };
    if (score >= 3) return { label: `Good (${password.length} characters)`, level: 3 };
    if (score >= 2) return { label: `Fair (${password.length} characters)`, level: 2 };
    return { label: `Weak (${password.length} characters)`, level: 1 };
  }

  async onSubmit(): Promise<void> {
    this.form.controls.email.setValue(
      this.form.controls.email.value.trim()
    );

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.isSubmitting.set(true);
    const { displayName, email, institutionalId } = this.form.getRawValue();
    const role = this.selectedRole();
    const normalizedEmail = email.trim();
    let user: User | null = null;
    let accountCreatedForThisAttempt = false;

    try {
      const activeUser = this.authService.currentUser;
      if (
        activeUser &&
        !activeUser.emailVerified &&
        activeUser.email?.trim().toLowerCase() === normalizedEmail.toLowerCase()
      ) {
        // Let applicants retry a failed draft save without creating a duplicate Auth account.
        user = activeUser;
      } else if (activeUser?.emailVerified && activeUser.email?.toLowerCase() === normalizedEmail.toLowerCase()) {
        this.errorMessage.set('This email is already verified. Sign in to continue.');
        return;
      } else {
        user = await this.authService.createAccountWithEmail(
          normalizedEmail,
          this.form.controls.password.value,
          displayName
        );
        accountCreatedForThisAttempt = true;
      }

      const draftEmail = user.email?.trim() || normalizedEmail.toLowerCase();

      try {
        await this.userProfileService.saveStudentRegistrationDraft({
          uid: user.uid,
          email: draftEmail,
          displayName: displayName.trim(),
          institutionalId: institutionalId.trim(),
          ...(role === 'instructor' ? { role: 'instructor' as const } : {}),
        });
      } catch (draftError) {
        if (accountCreatedForThisAttempt) {
          try {
            await this.authService.deleteCurrentAccount(user);
          } catch {
            this.errorMessage.set(
              'Your account was created, but registration could not be saved. Your session is still active. Retry this form to finish registration.'
            );
            return;
          }
        }
        this.errorMessage.set(this.userProfileService.mapFirestoreError(draftError));
        return;
      }

      const verificationSent = user.emailVerified
        ? true
        : await this.authService.sendVerificationEmailTo(user);
      if (user.emailVerified) {
        const profile = await this.authFlow.createPendingStudentProfileForCurrentUser();
        await this.router.navigateByUrl(
          profile.status === 'pending' ? '/pending-approval' : '/login'
        );
        return;
      }

      await this.router.navigate(['/verify-email'], {
        queryParams: verificationSent ? undefined : { sendFailed: '1' },
      });
    } catch (error) {
      this.errorMessage.set(this.authService.mapAuthError(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
