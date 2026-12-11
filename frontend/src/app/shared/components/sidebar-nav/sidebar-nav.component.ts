import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { NavItem } from '../../../core/navigation/role-navigation';
import { UserProfile } from '../../../core/models/user.model';
import { BrandLogoComponent } from '../brand-logo/brand-logo.component';

@Component({
  selector: 'app-sidebar-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, BrandLogoComponent],
  templateUrl: './sidebar-nav.component.html',
  styleUrl: './sidebar-nav.component.scss',
})
export class SidebarNavComponent {
  readonly items = input.required<readonly NavItem[]>();
  readonly roleLabel = input<string>('');
  readonly homeRoute = input<string>('/');
  readonly mobileOpen = input<boolean>(false);
  readonly profile = input<UserProfile | null>(null);

  readonly closeRequested = output<void>();

  onNavItemClick(): void {
    if (this.mobileOpen()) {
      this.closeRequested.emit();
    }
  }

  onCloseClick(): void {
    this.closeRequested.emit();
  }
}
