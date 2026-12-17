import {
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterOutlet,
} from '@angular/router';
import { catchError, filter, of, switchMap } from 'rxjs';

import {
  UserProfile,
  getHomeRouteForRole,
  getStatusRouteForProfile,
  isUserRole,
} from '../../../core/models/user.model';
import {
  getNavigationForRole,
  getRoleDisplayLabel,
} from '../../../core/navigation/role-navigation';
import { AuthService } from '../../../core/services/auth.service';
import { UserProfileService } from '../../../core/services/user-profile.service';
import { SidebarNavComponent } from '../sidebar-nav/sidebar-nav.component';
import { TopNavbarComponent } from '../top-navbar/top-navbar.component';

@Component({
  selector: 'app-dashboard-shell',
  standalone: true,
  imports: [RouterOutlet, SidebarNavComponent, TopNavbarComponent],
  templateUrl: './dashboard-shell.component.html',
  styleUrl: './dashboard-shell.component.scss',
})
export class DashboardShellComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly userProfileService = inject(UserProfileService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly profile = signal<UserProfile | null>(null);
  readonly mobileMenuOpen = signal(false);
  readonly pageTitle = signal('Overview');
  readonly isSigningOut = signal(false);
  readonly signOutError = signal<string | null>(null);
  readonly sessionError = signal<string | null>(null);

  readonly navItems = computed(() => {
    const current = this.profile();
    return current ? getNavigationForRole(current.role) : [];
  });

  readonly roleLabel = computed(() => {
    const current = this.profile();
    return current ? getRoleDisplayLabel(current.role) : '';
  });

  readonly homeRoute = computed(() => {
    const current = this.profile();
    return current ? getHomeRouteForRole(current.role) : '/';
  });

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.mobileMenuOpen()) {
      this.mobileMenuOpen.set(false);
    }
  }

  ngOnInit(): void {
    this.syncPageTitleFromRoute();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.mobileMenuOpen.set(false);
        this.syncPageTitleFromRoute();
      });

    this.observeActiveSession();
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  focusMainContent(mainElement: HTMLElement): void {
    mainElement.focus();
  }

  async onSignOut(): Promise<void> {
    if (this.isSigningOut()) {
      return;
    }

    this.signOutError.set(null);
    this.isSigningOut.set(true);

    try {
      await this.authService.signOut();
      document.body.classList.remove('student-dark');
      await this.router.navigate(['/login']);
    } catch (error) {
      this.signOutError.set(this.authService.mapAuthError(error));
    } finally {
      this.isSigningOut.set(false);
    }
  }

  private observeActiveSession(): void {
    const expectedRoleRaw = this.route.snapshot.data['expectedRole'];
    const expectedRole = isUserRole(expectedRoleRaw) ? expectedRoleRaw : null;

    this.authService.authState$
      .pipe(
        switchMap((user) => {
          if (!user) {
            return of({ kind: 'unauthenticated' as const });
          }
          if (!user.emailVerified) {
            return of({ kind: 'unverified' as const });
          }

          return this.userProfileService.observeUserProfile(user.uid).pipe(
            switchMap((userProfile) =>
              of({ kind: 'profile' as const, userProfile })
            ),
            catchError((error) =>
              of({
                kind: 'error' as const,
                message: this.userProfileService.mapFirestoreError(error),
              })
            )
          );
        }),
        catchError((error) =>
          of({
            kind: 'error' as const,
            message: this.authService.mapAuthError(error),
          })
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((state) => {
        void this.handleSessionState(state, expectedRole);
      });
  }

  private async handleSessionState(
    state:
      | { kind: 'unauthenticated' }
      | { kind: 'unverified' }
      | { kind: 'error'; message: string }
      | { kind: 'profile'; userProfile: UserProfile | null },
    expectedRole: string | null
  ): Promise<void> {
    switch (state.kind) {
      case 'unauthenticated':
        this.profile.set(null);
        await this.router.navigate(['/login']);
        return;

      case 'unverified':
        this.profile.set(null);
        await this.router.navigate(['/verify-email']);
        return;

      case 'error':
        this.profile.set(null);
        this.sessionError.set(state.message);
        await this.router.navigate(['/account-recovery'], {
          queryParams: { reason: 'profile-error' },
        });
        return;

      case 'profile': {
        const userProfile = state.userProfile;
        if (!userProfile) {
          this.profile.set(null);
          await this.router.navigate(['/account-recovery']);
          return;
        }

        if (userProfile.status !== 'approved') {
          this.profile.set(null);
          await this.router.navigateByUrl(getStatusRouteForProfile(userProfile));
          return;
        }

        if (expectedRole && userProfile.role !== expectedRole) {
          this.profile.set(null);
          await this.router.navigate([getHomeRouteForRole(userProfile.role)]);
          return;
        }

        this.sessionError.set(null);
        this.profile.set(userProfile);
      }
    }
  }

  private syncPageTitleFromRoute(): void {
    let currentRoute: ActivatedRoute | null = this.route;
    while (currentRoute?.firstChild) {
      currentRoute = currentRoute.firstChild;
    }

    const routePageTitle = currentRoute?.snapshot.data['pageTitle'];
    if (typeof routePageTitle === 'string' && routePageTitle.trim()) {
      this.pageTitle.set(routePageTitle);
      return;
    }

    this.pageTitle.set('Overview');
  }
}
