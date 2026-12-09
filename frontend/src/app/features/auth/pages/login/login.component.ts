import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthShellComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly authFlow = inject(AuthFlowService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly infoMessage = signal<string | null>(null);
  readonly isSendingReset = signal(false);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    rememberCredentials: [true],
  });

  togglePasswordVisibility(): void {
    this.showPassword.update((current) => !current);
  }

  hasFieldError(controlName: 'email' | 'password'): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.dirty || control.touched);
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.infoMessage.set(null);
    this.isSubmitting.set(true);

    const { email, password, rememberCredentials } = this.form.getRawValue();
    const preferredRedirect = this.route.snapshot.queryParamMap.get('redirect');

    try {
      await this.authService.signInWithEmail(email, password, rememberCredentials);

      const resolution = await this.authFlow.resolveCurrentAccountState({
        reloadUser: true,
        preferredRedirect,
      });

      switch (resolution.kind) {
        case 'unauthenticated':
          this.errorMessage.set('Authentication did not complete. Please try again.');
          break;
        case 'unverified':
          await this.router.navigate(['/verify-email']);
          break;
        case 'missing-profile':
          await this.router.navigate(['/account-recovery']);
          break;
        case 'profile-error':
          await this.router.navigate(['/account-recovery'], {
            queryParams: { reason: 'profile-error' },
          });
          break;
        case 'profile-ready':
          await this.router.navigateByUrl(resolution.targetRoute);
          break;
      }
    } catch (error) {
      this.errorMessage.set(this.authService.mapAuthError(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async onForgotPassword(): Promise<void> {
    const email = this.form.controls.email.value.trim();
    if (!email || this.form.controls.email.invalid) {
      this.form.controls.email.markAsTouched();
      this.errorMessage.set('Enter a valid university email address to reset your password.');
      this.infoMessage.set(null);
      return;
    }

    this.errorMessage.set(null);
    this.infoMessage.set(null);
    this.isSendingReset.set(true);
    try {
      await this.authService.sendPasswordReset(email);
      this.infoMessage.set('If an account exists for this email, a password reset link has been sent.');
    } catch (error) {
      const message = this.authService.mapPasswordResetError(error);
      if (message) {
        this.errorMessage.set(message);
      } else {
        this.infoMessage.set('If an account exists for this email, a password reset link has been sent.');
      }
    } finally {
      this.isSendingReset.set(false);
    }
  }
}
