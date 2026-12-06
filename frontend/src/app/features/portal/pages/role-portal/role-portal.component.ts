import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { UserProfile, UserRole, isUserRole } from '../../../../core/models/user.model';
import { getRoleDisplayLabel } from '../../../../core/navigation/role-navigation';
import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { SurfaceCardComponent } from '../../../../shared/components/surface-card/surface-card.component';

@Component({
  selector: 'app-role-portal',
  standalone: true,
  imports: [PageHeaderComponent, SurfaceCardComponent, EmptyStateComponent],
  templateUrl: './role-portal.component.html',
  styleUrl: './role-portal.component.scss',
})
export class RolePortalComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly authFlow = inject(AuthFlowService);

  readonly expectedRole = signal<UserRole>('student');
  readonly profile = signal<UserProfile | null>(null);

  get roleDisplayLabel(): string {
    return getRoleDisplayLabel(this.expectedRole());
  }

  async ngOnInit(): Promise<void> {
    const dataRole =
      this.route.parent?.snapshot.data['expectedRole'] ??
      this.route.snapshot.data['expectedRole'];
    if (isUserRole(dataRole)) {
      this.expectedRole.set(dataRole);
    }

    const resolution = await this.authFlow.resolveCurrentAccountState();
    if (resolution.kind === 'profile-ready') {
      this.profile.set(resolution.profile);
    }
  }
}
