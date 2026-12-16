import { TestBed } from '@angular/core/testing';
import { User } from '@angular/fire/auth';
import { Timestamp } from '@angular/fire/firestore';

import { UserProfile } from '../models/user.model';
import { AuthFlowService } from './auth-flow.service';
import { AuthService } from './auth.service';
import { UserProfileService } from './user-profile.service';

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

describe('AuthFlowService', () => {
  let service: AuthFlowService;
  let authServiceMock: {
    waitForAuthReady: ReturnType<typeof vi.fn>;
    reloadCurrentUser: ReturnType<typeof vi.fn>;
  };
  let profileServiceMock: {
    getUserProfile: ReturnType<typeof vi.fn>;
    getStudentRegistrationDraft: ReturnType<typeof vi.fn>;
    createPendingStudentProfile: ReturnType<typeof vi.fn>;
    mapFirestoreError: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    authServiceMock = {
      waitForAuthReady: vi.fn(),
      reloadCurrentUser: vi.fn(),
    };
    profileServiceMock = {
      getUserProfile: vi.fn(),
      getStudentRegistrationDraft: vi.fn().mockResolvedValue(null),
      createPendingStudentProfile: vi.fn(),
      mapFirestoreError: vi.fn().mockReturnValue('Firestore error'),
    };

    TestBed.configureTestingModule({
      providers: [
        AuthFlowService,
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserProfileService, useValue: profileServiceMock },
      ],
    });

    service = TestBed.inject(AuthFlowService);
  });

  it('returns unauthenticated when no Firebase user is present', async () => {
    authServiceMock.waitForAuthReady.mockResolvedValue(null);

    const resolution = await service.resolveCurrentAccountState();
    expect(resolution).toEqual({ kind: 'unauthenticated' });
  });

  it('returns unverified when emailVerified is false', async () => {
    const user = { uid: 'u1', emailVerified: false } as User;
    authServiceMock.waitForAuthReady.mockResolvedValue(user);

    const resolution = await service.resolveCurrentAccountState();
    expect(resolution).toEqual({ kind: 'unverified', user });
  });

  it('returns missing-profile when verified user has no Firestore document', async () => {
    const user = { uid: 'u1', emailVerified: true } as User;
    authServiceMock.reloadCurrentUser.mockResolvedValue(user);
    profileServiceMock.getUserProfile.mockResolvedValue(null);

    const resolution = await service.resolveCurrentAccountState({ reloadUser: true });
    expect(resolution).toEqual({ kind: 'missing-profile', user });
  });

  it('routes non-approved statuses to their respective status screens even if redirect is set', async () => {
    const user = { uid: 'u1', emailVerified: true } as User;
    authServiceMock.waitForAuthReady.mockResolvedValue(user);

    for (const [status, expectedRoute] of [
      ['pending', '/pending-approval'],
      ['rejected', '/account-rejected'],
      ['suspended', '/account-suspended'],
    ] as const) {
      profileServiceMock.getUserProfile.mockResolvedValue(makeProfile({ status }));
      const resolution = await service.resolveCurrentAccountState({
        preferredRedirect: '/student',
      });
      expect(resolution.kind).toBe('profile-ready');
      if (resolution.kind === 'profile-ready') {
        expect(resolution.targetRoute).toBe(expectedRoute);
      }
    }
  });

  it('sanitizes external redirect URLs and routes approved users safely', async () => {
    const user = { uid: 'u1', emailVerified: true } as User;
    authServiceMock.waitForAuthReady.mockResolvedValue(user);
    profileServiceMock.getUserProfile.mockResolvedValue(
      makeProfile({ role: 'instructor', status: 'approved' })
    );

    const unsafe = await service.resolveCurrentAccountState({
      preferredRedirect: 'https://evil.example.com',
    });
    expect(unsafe.kind === 'profile-ready' && unsafe.targetRoute).toBe('/instructor');

    const safe = await service.resolveCurrentAccountState({
      preferredRedirect: '/instructor',
    });
    expect(safe.kind === 'profile-ready' && safe.targetRoute).toBe('/instructor');
  });

  it('routes approved accounts to the home page for each supported role', async () => {
    const user = { uid: 'u1', emailVerified: true } as User;
    authServiceMock.waitForAuthReady.mockResolvedValue(user);

    for (const [role, expectedRoute] of [
      ['student', '/student'],
      ['instructor', '/instructor'],
      ['admin', '/admin'],
    ] as const) {
      profileServiceMock.getUserProfile.mockResolvedValue(
        makeProfile({ role, status: 'approved' })
      );
      const resolution = await service.resolveCurrentAccountState();
      expect(resolution.kind).toBe('profile-ready');
      if (resolution.kind === 'profile-ready') {
        expect(resolution.targetRoute).toBe(expectedRoute);
      }
    }
  });

  it('prevents pending profile creation when emailVerified is false', async () => {
    authServiceMock.reloadCurrentUser.mockResolvedValue({
      uid: 'u1',
      email: 'u1@example.com',
      emailVerified: false,
    } as User);

    await expect(
      service.createPendingStudentProfileForCurrentUser('Jane Doe')
    ).rejects.toThrow(/verify your email/);
    expect(profileServiceMock.createPendingStudentProfile).not.toHaveBeenCalled();
  });

  it('creates pending student profile once emailVerified is true', async () => {
    authServiceMock.reloadCurrentUser.mockResolvedValue({
      uid: 'u1',
      email: 'u1@example.com',
      displayName: 'Jane Doe',
      emailVerified: true,
    } as User);
    const created = makeProfile({ status: 'pending' });
    profileServiceMock.createPendingStudentProfile.mockResolvedValue(created);

    const result = await service.createPendingStudentProfileForCurrentUser();
    expect(profileServiceMock.createPendingStudentProfile).toHaveBeenCalledWith(
      {
        uid: 'u1',
        email: 'u1@example.com',
        displayName: 'Jane Doe',
        role: 'student',
        institutionalId: null,
        registrationPolicyAcceptedAt: null,
      },
      null
    );
    expect(result).toBe(created);
  });

  it('passes saved registration draft data when creating pending student profile', async () => {
    const policyAcceptedAt = Timestamp.now();
    const draft = {
      uid: 'u1',
      email: 'u1@example.com',
      displayName: 'Jane Draft',
      institutionalId: 'STU-2026-0099',
      policyAcceptedAt,
    };
    authServiceMock.reloadCurrentUser.mockResolvedValue({
      uid: 'u1',
      email: 'u1@example.com',
      displayName: null,
      emailVerified: true,
    } as User);
    profileServiceMock.getStudentRegistrationDraft.mockResolvedValue(draft);
    const created = makeProfile({
      status: 'pending',
      displayName: 'Jane Draft',
      institutionalId: 'STU-2026-0099',
      registrationPolicyAcceptedAt: policyAcceptedAt,
    });
    profileServiceMock.createPendingStudentProfile.mockResolvedValue(created);

    const result = await service.createPendingStudentProfileForCurrentUser();
    expect(profileServiceMock.createPendingStudentProfile).toHaveBeenCalledWith(
      {
        uid: 'u1',
        email: 'u1@example.com',
        displayName: 'Jane Draft',
        role: 'student',
        institutionalId: 'STU-2026-0099',
        registrationPolicyAcceptedAt: policyAcceptedAt,
      },
      draft
    );
    expect(result).toBe(created);
  });

  it('rejects mismatched email between registration draft and verified Auth user', async () => {
    authServiceMock.reloadCurrentUser.mockResolvedValue({
      uid: 'u1',
      email: 'u1@example.com',
      displayName: 'Jane Doe',
      emailVerified: true,
    } as User);
    profileServiceMock.getStudentRegistrationDraft.mockResolvedValue({
      uid: 'u1',
      email: 'other@example.com',
      displayName: 'Jane Doe',
      institutionalId: 'STU-2026-0099',
      policyAcceptedAt: Timestamp.now(),
    });

    await expect(service.createPendingStudentProfileForCurrentUser()).rejects.toThrow(
      /does not match/
    );
    expect(profileServiceMock.createPendingStudentProfile).not.toHaveBeenCalled();
  });
});
