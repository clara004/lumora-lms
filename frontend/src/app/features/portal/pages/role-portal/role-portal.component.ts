import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { UserProfile, UserRole } from '../../../../core/models/user.model';
import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-role-portal',
  standalone: true,
  imports: [AuthShellComponent],
  templateUrl: './role-portal.component.html',
  styleUrl: './role-portal.component.scss',
})
export class RolePortalComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly authFlow = inject(AuthFlowService);

  readonly expectedRole = signal<UserRole>('student');
  readonly profile = signal<UserProfile | null>(null);
  readonly isSigningOut = signal(false);

  async ngOnInit(): Promise<void> {
    const dataRole = this.route.snapshot.data['expectedRole'];
    if (dataRole === 'student' || dataRole === 'instructor' || dataRole === 'admin') {
      this.expectedRole.set(dataRole);
    }

    const resolution = await this.authFlow.resolveCurrentAccountState();
    if (resolution.kind === 'profile-ready') {
      this.profile.set(resolution.profile);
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
