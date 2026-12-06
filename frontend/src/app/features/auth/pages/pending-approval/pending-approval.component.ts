import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { UserProfile, getStatusRouteForProfile } from '../../../../core/models/user.model';
import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-pending-approval',
  standalone: true,
  imports: [AuthShellComponent],
  templateUrl: './pending-approval.component.html',
  styleUrl: './pending-approval.component.scss',
})
export class PendingApprovalComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly authFlow = inject(AuthFlowService);
  private readonly router = inject(Router);

  readonly profile = signal<UserProfile | null>(null);
  readonly isRefreshing = signal(false);
  readonly isSigningOut = signal(false);
  readonly statusMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.refreshStatus(false);
  }

  async onCheckStatus(): Promise<void> {
    await this.refreshStatus(true);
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

  private async refreshStatus(showStillPendingNotice: boolean): Promise<void> {
    this.isRefreshing.set(true);
    this.errorMessage.set(null);
    this.statusMessage.set(null);

    try {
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
          if (resolution.profile.status !== 'pending') {
            await this.router.navigateByUrl(getStatusRouteForProfile(resolution.profile));
            return;
          }
          if (showStillPendingNotice) {
            this.statusMessage.set(
              'Your account is still awaiting administrator approval. Please check back later.'
            );
          }
          break;
      }
    } finally {
      this.isRefreshing.set(false);
    }
  }
}
