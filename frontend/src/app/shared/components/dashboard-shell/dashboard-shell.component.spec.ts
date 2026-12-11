import { TestBed } from '@angular/core/testing';
import { User } from '@angular/fire/auth';
import { Timestamp } from '@angular/fire/firestore';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { BehaviorSubject, throwError } from 'rxjs';

import { UserProfile } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { UserProfileService } from '../../../core/services/user-profile.service';
import { DashboardShellComponent } from './dashboard-shell.component';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'user-1',
    email: 'student@example.com',
    displayName: 'Jane Student',
    role: 'student',
    status: 'approved',
    studentNumber: null,
    institutionalId: null,
    institutionalIdVerified: false,
    institutionalIdVerifiedAt: null,
    institutionalIdVerifiedBy: null,
    registrationPolicyAcceptedAt: null,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    ...overrides,
  };
}

describe('DashboardShellComponent', () => {
  let authState$: BehaviorSubject<User | null>;
  let profile$: BehaviorSubject<UserProfile | null>;
  let authServiceMock: {
    authState$: BehaviorSubject<User | null>;
    signOut: ReturnType<typeof vi.fn>;
    mapAuthError: ReturnType<typeof vi.fn>;
  };
  let userProfileServiceMock: {
    observeUserProfile: ReturnType<typeof vi.fn>;
    mapFirestoreError: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(async () => {
    authState$ = new BehaviorSubject<User | null>({
      uid: 'user-1',
      email: 'student@example.com',
      emailVerified: true,
    } as User);
    profile$ = new BehaviorSubject<UserProfile | null>(makeProfile());

    authServiceMock = {
      authState$,
      signOut: vi.fn().mockResolvedValue(undefined),
      mapAuthError: vi.fn().mockReturnValue('Unable to sign out.'),
    };

    userProfileServiceMock = {
      observeUserProfile: vi.fn().mockReturnValue(profile$),
      mapFirestoreError: vi.fn().mockReturnValue('Firestore profile error.'),
    };

    await TestBed.configureTestingModule({
      imports: [DashboardShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserProfileService, useValue: userProfileServiceMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { expectedRole: 'student' } },
            firstChild: null,
          },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('renders role navigation and user details for an approved user', () => {
    const fixture = TestBed.createComponent(DashboardShellComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Jane Student');
    expect(el.textContent).toContain('Dashboard');
    expect(el.textContent).toContain('Explore Courses');
    expect(el.textContent).toContain('My Courses');
    expect(el.textContent).toContain('Assignments');
    expect(el.textContent).toContain('Grades & Progress');
  });

  it('toggles and closes mobile drawer via menu button, backdrop, and Escape key', () => {
    const fixture = TestBed.createComponent(DashboardShellComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.dashboard-backdrop')).toBeNull();

    const menuBtn = el.querySelector('.topbar__menu-btn') as HTMLButtonElement;
    menuBtn.click();
    fixture.detectChanges();

    const backdrop = el.querySelector('.dashboard-backdrop') as HTMLElement;
    expect(backdrop).not.toBeNull();
    expect(fixture.componentInstance.mobileMenuOpen()).toBe(true);

    backdrop.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.mobileMenuOpen()).toBe(false);

    menuBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.mobileMenuOpen()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.mobileMenuOpen()).toBe(false);
  });

  it('signs out and navigates to /login, or displays an error if sign-out fails', async () => {
    const fixture = TestBed.createComponent(DashboardShellComponent);
    fixture.detectChanges();

    await fixture.componentInstance.onSignOut();
    expect(authServiceMock.signOut).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);

    authServiceMock.signOut.mockRejectedValueOnce(new Error('network fail'));
    await fixture.componentInstance.onSignOut();
    fixture.detectChanges();

    expect(fixture.componentInstance.signOutError()).toBe('Unable to sign out.');
    expect(fixture.componentInstance.isSigningOut()).toBe(false);
  });

  it('redirects immediately when auth session ends or email becomes unverified', async () => {
    const fixture = TestBed.createComponent(DashboardShellComponent);
    fixture.detectChanges();

    authState$.next(null);
    await Promise.resolve();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(fixture.componentInstance.profile()).toBeNull();

    authState$.next({ uid: 'user-1', emailVerified: false } as User);
    await Promise.resolve();
    expect(router.navigate).toHaveBeenCalledWith(['/verify-email']);
  });

  it('redirects when Firestore profile becomes invalid, non-approved, or mismatched role', async () => {
    const fixture = TestBed.createComponent(DashboardShellComponent);
    fixture.detectChanges();

    profile$.next(makeProfile({ status: 'suspended' }));
    await Promise.resolve();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/account-suspended');
    expect(fixture.componentInstance.profile()).toBeNull();

    profile$.next(makeProfile({ role: 'instructor', status: 'approved' }));
    await Promise.resolve();
    expect(router.navigate).toHaveBeenCalledWith(['/instructor']);

    profile$.next(null);
    await Promise.resolve();
    expect(router.navigate).toHaveBeenCalledWith(['/account-recovery']);
  });

  it('fails closed when observing Firestore profile errors', async () => {
    userProfileServiceMock.observeUserProfile.mockReturnValue(
      throwError(() => ({ code: 'permission-denied' }))
    );

    const fixture = TestBed.createComponent(DashboardShellComponent);
    fixture.detectChanges();
    await Promise.resolve();

    expect(fixture.componentInstance.profile()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/account-recovery'], {
      queryParams: { reason: 'profile-error' },
    });
  });
});
