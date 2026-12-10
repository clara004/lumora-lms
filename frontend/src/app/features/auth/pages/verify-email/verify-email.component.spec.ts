import { TestBed } from '@angular/core/testing';
import { User } from '@angular/fire/auth';
import { Timestamp } from '@angular/fire/firestore';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { VerifyEmailComponent } from './verify-email.component';

describe('VerifyEmailComponent', () => {
  let authServiceMock: {
    currentUser: User | null;
    waitForAuthReady: ReturnType<typeof vi.fn>;
    reloadCurrentUser: ReturnType<typeof vi.fn>;
    resendVerificationEmail: ReturnType<typeof vi.fn>;
    signOut: ReturnType<typeof vi.fn>;
    mapAuthError: ReturnType<typeof vi.fn>;
  };
  let userProfileServiceMock: {
    getUserProfile: ReturnType<typeof vi.fn>;
    getStudentRegistrationDraft: ReturnType<typeof vi.fn>;
    mapFirestoreError: ReturnType<typeof vi.fn>;
  };
  let authFlowMock: {
    createPendingStudentProfileForCurrentUser: ReturnType<typeof vi.fn>;
  };
  let queryParamGet: ReturnType<typeof vi.fn>;
  let router: Router;

  beforeEach(async () => {
    authServiceMock = {
      currentUser: null,
      waitForAuthReady: vi.fn(),
      reloadCurrentUser: vi.fn(),
      resendVerificationEmail: vi.fn(),
      signOut: vi.fn().mockResolvedValue(undefined),
      mapAuthError: vi.fn().mockReturnValue('Auth error'),
    };
    userProfileServiceMock = {
      getUserProfile: vi.fn().mockResolvedValue(null),
      getStudentRegistrationDraft: vi.fn().mockResolvedValue(null),
      mapFirestoreError: vi.fn().mockReturnValue('Profile save failed'),
    };
    authFlowMock = {
      createPendingStudentProfileForCurrentUser: vi.fn().mockResolvedValue({
        uid: 'u1',
        status: 'pending',
      }),
    };
    queryParamGet = vi.fn().mockReturnValue(null);

    await TestBed.configureTestingModule({
      imports: [VerifyEmailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: queryParamGet } } },
        },
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserProfileService, useValue: userProfileServiceMock },
        { provide: AuthFlowService, useValue: authFlowMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('completes profile from saved registration draft after email verification even if Auth displayName is missing', async () => {
    const verifiedUser = {
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: null,
      emailVerified: true,
    } as unknown as User;
    authServiceMock.waitForAuthReady.mockResolvedValue(verifiedUser);
    authServiceMock.currentUser = verifiedUser;
    userProfileServiceMock.getStudentRegistrationDraft.mockResolvedValue({
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: 'Jane Draft',
      institutionalId: 'STU-2026-0001',
      policyAcceptedAt: Timestamp.now(),
    });

    const fixture = TestBed.createComponent(VerifyEmailComponent);
    await fixture.componentInstance.ngOnInit();

    expect(authFlowMock.createPendingStudentProfileForCurrentUser).toHaveBeenCalledWith(
      'Jane Draft'
    );
    expect(router.navigate).toHaveBeenCalledWith(['/pending-approval']);
  });

  it('surfaces sendFailed warning when verification email delivery failed on registration', async () => {
    queryParamGet.mockReturnValue('1');
    authServiceMock.waitForAuthReady.mockResolvedValue({
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: 'Jane Doe',
      emailVerified: false,
    } as unknown as User);

    const fixture = TestBed.createComponent(VerifyEmailComponent);
    await fixture.componentInstance.ngOnInit();

    expect(fixture.componentInstance.errorMessage()).toContain('sending the verification email failed');
  });

  it('creates pending profile when user checks verification and is verified', async () => {
    const unverifiedUser = {
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: 'Jane Doe',
      emailVerified: false,
    } as unknown as User;
    const verifiedUser = {
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: 'Jane Doe',
      emailVerified: true,
    } as unknown as User;
    authServiceMock.waitForAuthReady.mockResolvedValue(unverifiedUser);
    authServiceMock.reloadCurrentUser.mockResolvedValue(verifiedUser);
    authServiceMock.currentUser = verifiedUser;

    const fixture = TestBed.createComponent(VerifyEmailComponent);
    await fixture.componentInstance.ngOnInit();
    await fixture.componentInstance.onCheckVerification();

    expect(authFlowMock.createPendingStudentProfileForCurrentUser).toHaveBeenCalledWith(
      'Jane Doe'
    );
    expect(router.navigate).toHaveBeenCalledWith(['/pending-approval']);
  });
});
