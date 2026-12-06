import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { UserProfile, getStatusRouteForProfile } from '../../../../core/models/user.model';
import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-account-suspended',
  standalone: true,
  imports: [AuthShellComponent],
  templateUrl: './account-suspended.component.html',
  styleUrl: './account-suspended.component.scss',
})
export class AccountSuspendedComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly authFlow = inject(AuthFlowService);
  private readonly router = inject(Router);

  readonly profile = signal<UserProfile | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly isSigningOut = signal(false);

  async ngOnInit(): Promise<void> {
    const resolution = await this.authFlow.resolveCurrentAccountState();
    switch (resolution.kind) {
      case 'unauthenticated':
        await this.router.navigate(['/login']);
        break;
      case 'unverified':
        await this.router.navigate(['/verify-email']);
        break;
      case 'missing-profile':
        await this.router.navigate(['/account-recovery']);
        break;
      case 'profile-error':
        this.errorMessage.set(resolution.message);
        break;
      case 'profile-ready':
        this.profile.set(resolution.profile);
        if (resolution.profile.status !== 'suspended') {
          await this.router.navigateByUrl(getStatusRouteForProfile(resolution.profile));
        }
        break;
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
}
