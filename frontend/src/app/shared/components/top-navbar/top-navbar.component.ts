import { Component, computed, input, output } from '@angular/core';

import { UserProfile } from '../../../core/models/user.model';
import { getRoleDisplayLabel } from '../../../core/navigation/role-navigation';

@Component({
  selector: 'app-top-navbar',
  standalone: true,
  templateUrl: './top-navbar.component.html',
  styleUrl: './top-navbar.component.scss',
})
export class TopNavbarComponent {
  readonly profile = input<UserProfile | null>(null);
  readonly pageTitle = input<string>('Overview');
  readonly menuOpen = input<boolean>(false);
  readonly isSigningOut = input<boolean>(false);
  readonly signOutError = input<string | null>(null);

  readonly menuToggle = output<void>();
  readonly signOutRequested = output<void>();

  readonly roleLabel = computed(() => {
    const current = this.profile();
    return current ? getRoleDisplayLabel(current.role) : '';
  });

  onMenuToggle(): void {
    this.menuToggle.emit();
  }

  onSignOut(): void {
    if (!this.isSigningOut()) {
      this.signOutRequested.emit();
    }
  }
}
