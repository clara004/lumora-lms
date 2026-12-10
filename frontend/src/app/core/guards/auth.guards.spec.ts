import { TestBed } from '@angular/core/testing';
import { User } from '@angular/fire/auth';
import { Timestamp } from '@angular/fire/firestore';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';

import { UserProfile } from '../models/user.model';
import { AuthFlowService } from '../services/auth-flow.service';
import { AuthService } from '../services/auth.service';
import { UserProfileService } from '../services/user-profile.service';
import { approvedAccountGuard } from './approved-account.guard';
import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';
import { roleGuard } from './role.guard';
import { verifiedEmailGuard } from './verified-email.guard';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'user-1',
    email: 'user-1@example.com',
    displayName: 'User One',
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

describe('Authentication and Authorization Guards', () => {
  let router: Router;
  let authServiceMock: {
    waitForAuthReady: ReturnType<typeof vi.fn>;
    reloadCurrentUser: ReturnType<typeof vi.fn>;
  };
  let userProfileServiceMock: {
    getUserProfile: ReturnType<typeof vi.fn>;
  };
  let authFlowMock: {
    resolveCurrentAccountState: ReturnType<typeof vi.fn>;
  };

  const dummyRoute = {
    queryParamMap: new Map<string, string>(),
  } as unknown as ActivatedRouteSnapshot;

  function makeState(url: string): RouterStateSnapshot {
    return { url } as RouterStateSnapshot;
  }

  beforeEach(() => {
    authServiceMock = {
      waitForAuthReady: vi.fn(),
      reloadCurrentUser: vi.fn(),
    };
    userProfileServiceMock = {
      getUserProfile: vi.fn(),
    };
    authFlowMock = {
      resolveCurrentAccountState: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserProfileService, useValue: userProfileServiceMock },
        { provide: AuthFlowService, useValue: authFlowMock },
      ],
    });

    router = TestBed.inject(Router);
  });

  describe('authGuard', () => {
    it('redirects unauthenticated users to /login with redirect query param', async () => {
      authServiceMock.waitForAuthReady.mockResolvedValue(null);

      const result = await TestBed.runInInjectionContext(() =>
        authGuard(dummyRoute, makeState('/student'))
      );

      expect(result instanceof UrlTree).toBe(true);
      expect(router.serializeUrl(result as UrlTree)).toBe('/login?redirect=%2Fstudent');
    });

    it('allows authenticated users', async () => {
      authServiceMock.waitForAuthReady.mockResolvedValue({ uid: 'u1' } as User);

      const result = await TestBed.runInInjectionContext(() =>
        authGuard(dummyRoute, makeState('/student'))
      );

      expect(result).toBe(true);
    });
  });

  describe('verifiedEmailGuard', () => {
    it('reloads unverified user and redirects to /verify-email if still unverified', async () => {
      const unverified = { uid: 'u1', emailVerified: false } as User;
      authServiceMock.waitForAuthReady.mockResolvedValue(unverified);
      authServiceMock.reloadCurrentUser.mockResolvedValue(unverified);

      const result = await TestBed.runInInjectionContext(() =>
        verifiedEmailGuard(dummyRoute, makeState('/student'))
      );

      expect(authServiceMock.reloadCurrentUser).toHaveBeenCalled();
      expect(router.serializeUrl(result as UrlTree)).toBe('/verify-email');
    });

    it('allows access when reload shows emailVerified is true', async () => {
      authServiceMock.waitForAuthReady.mockResolvedValue({
        uid: 'u1',
        emailVerified: false,
      } as User);
      authServiceMock.reloadCurrentUser.mockResolvedValue({
        uid: 'u1',
        emailVerified: true,
      } as User);

      const result = await TestBed.runInInjectionContext(() =>
        verifiedEmailGuard(dummyRoute, makeState('/student'))
      );

      expect(result).toBe(true);
    });
  });

  describe('approvedAccountGuard', () => {
    it('blocks pending, rejected, suspended, and missing-profile accounts', async () => {
      authServiceMock.waitForAuthReady.mockResolvedValue({
        uid: 'u1',
        emailVerified: true,
      } as User);

      userProfileServiceMock.getUserProfile.mockResolvedValueOnce(null);
      let res = await TestBed.runInInjectionContext(() =>
        approvedAccountGuard(dummyRoute, makeState('/student'))
      );
      expect(router.serializeUrl(res as UrlTree)).toBe('/account-recovery');

      for (const [status, expectedPath] of [
        ['pending', '/pending-approval'],
        ['rejected', '/account-rejected'],
        ['suspended', '/account-suspended'],
      ] as const) {
        userProfileServiceMock.getUserProfile.mockResolvedValueOnce(
          makeProfile({ status })
        );
        res = await TestBed.runInInjectionContext(() =>
          approvedAccountGuard(dummyRoute, makeState('/student'))
        );
        expect(router.serializeUrl(res as UrlTree)).toBe(expectedPath);
      }
    });

    it('allows approved accounts', async () => {
      authServiceMock.waitForAuthReady.mockResolvedValue({
        uid: 'u1',
        emailVerified: true,
      } as User);
      userProfileServiceMock.getUserProfile.mockResolvedValue(
        makeProfile({ status: 'approved' })
      );

      const res = await TestBed.runInInjectionContext(() =>
        approvedAccountGuard(dummyRoute, makeState('/student'))
      );
      expect(res).toBe(true);
    });
  });

  describe('roleGuard', () => {
    it('allows matching approved role and redirects mismatched role to its own home route', async () => {
      authServiceMock.waitForAuthReady.mockResolvedValue({
        uid: 'u1',
        emailVerified: true,
      } as User);

      userProfileServiceMock.getUserProfile.mockResolvedValueOnce(
        makeProfile({ role: 'student', status: 'approved' })
      );
      const denied = await TestBed.runInInjectionContext(() =>
        roleGuard(['admin'])(dummyRoute, makeState('/admin'))
      );
      expect(router.serializeUrl(denied as UrlTree)).toBe('/student');

      userProfileServiceMock.getUserProfile.mockResolvedValueOnce(
        makeProfile({ role: 'admin', status: 'approved' })
      );
      const allowed = await TestBed.runInInjectionContext(() =>
        roleGuard(['admin'])(dummyRoute, makeState('/admin'))
      );
      expect(allowed).toBe(true);
    });
  });

  describe('guestGuard', () => {
    it('allows unauthenticated users and redirects authenticated users', async () => {
      authFlowMock.resolveCurrentAccountState.mockResolvedValueOnce({
        kind: 'unauthenticated',
      });
      const guestResult = await TestBed.runInInjectionContext(() =>
        guestGuard(
          { queryParamMap: { get: () => null } } as unknown as ActivatedRouteSnapshot,
          makeState('/login')
        )
      );
      expect(guestResult).toBe(true);

      authFlowMock.resolveCurrentAccountState.mockResolvedValueOnce({
        kind: 'unverified',
        user: { uid: 'u1' } as User,
      });
      const unverifiedResult = await TestBed.runInInjectionContext(() =>
        guestGuard(
          { queryParamMap: { get: () => null } } as unknown as ActivatedRouteSnapshot,
          makeState('/login')
        )
      );
      expect(router.serializeUrl(unverifiedResult as UrlTree)).toBe('/verify-email');
    });
  });
});
