import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';

import { UserProfile } from '../../../core/models/user.model';
import { getRoleDisplayLabel } from '../../../core/navigation/role-navigation';

@Component({
  selector: 'app-top-navbar',
  standalone: true,
  templateUrl: './top-navbar.component.html',
  styleUrl: './top-navbar.component.scss',
})
export class TopNavbarComponent {
  private readonly router = inject(Router);
  readonly profile = input<UserProfile | null>(null);
  readonly pageTitle = input<string>('Overview');
  readonly menuOpen = input<boolean>(false);
  readonly isSigningOut = input<boolean>(false);
  readonly signOutError = input<string | null>(null);

  readonly menuToggle = output<void>();
  readonly signOutRequested = output<void>();
  readonly searchTerm = signal('');
  readonly darkMode = signal(false);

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

  onSearchKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && this.searchTerm().trim()) {
      void this.router.navigate(['/student/courses'], { queryParams: { search: this.searchTerm().trim() } });
    }
  }

  goAssignments(): void { void this.router.navigate(['/student/assignments']); }
  toggleDarkMode(): void {
    this.darkMode.update((enabled) => !enabled);
    document.body.classList.toggle('student-dark', this.darkMode());
  }
}
