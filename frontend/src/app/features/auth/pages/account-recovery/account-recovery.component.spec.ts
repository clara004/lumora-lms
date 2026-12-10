import { TestBed } from '@angular/core/testing';
import { User } from '@angular/fire/auth';
import { Timestamp } from '@angular/fire/firestore';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { AccountRecoveryComponent } from './account-recovery.component';

describe('AccountRecoveryComponent', () => {
  let authServiceMock: {
    signOut: ReturnType<typeof vi.fn>;
  };
  let userProfileServiceMock: {
    getStudentRegistrationDraft: ReturnType<typeof vi.fn>;
    mapFirestoreError: ReturnType<typeof vi.fn>;
  };
  let authFlowMock: {
    resolveCurrentAccountState: ReturnType<typeof vi.fn>;
    createPendingStudentProfileForCurrentUser: ReturnType<typeof vi.fn>;
  };
  let queryParamGet: ReturnType<typeof vi.fn>;
  let router: Router;

  beforeEach(async () => {
    authServiceMock = {
      signOut: vi.fn().mockResolvedValue(undefined),
    };
    userProfileServiceMock = {
      getStudentRegistrationDraft: vi.fn().mockResolvedValue(null),
      mapFirestoreError: vi.fn().mockReturnValue('Unable to complete profile setup.'),
    };
    authFlowMock = {
      resolveCurrentAccountState: vi.fn(),
      createPendingStudentProfileForCurrentUser: vi.fn().mockResolvedValue({
        uid: 'u1',
        status: 'pending',
      }),
    };
    queryParamGet = vi.fn().mockReturnValue(null);

    await TestBed.configureTestingModule({
      imports: [AccountRecoveryComponent],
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

  it('automatically resumes pending profile creation when a verified user has a saved registration draft', async () => {
    const user = { uid: 'u1', email: 'jane@university.edu', emailVerified: true } as User;
    authFlowMock.resolveCurrentAccountState.mockResolvedValue({
      kind: 'missing-profile',
      user,
    });
    userProfileServiceMock.getStudentRegistrationDraft.mockResolvedValue({
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: 'Jane Draft',
      institutionalId: 'STU-2026-0001',
      policyAcceptedAt: Timestamp.now(),
    });

    const fixture = TestBed.createComponent(AccountRecoveryComponent);
    await fixture.componentInstance.ngOnInit();

    expect(authFlowMock.createPendingStudentProfileForCurrentUser).toHaveBeenCalledWith(
      'Jane Draft'
    );
    expect(router.navigate).toHaveBeenCalledWith(['/pending-approval']);
  });

  it('retains the saved draft view and allows retry if profile creation fails transiently', async () => {
    const user = { uid: 'u1', email: 'jane@university.edu', emailVerified: true } as User;
    authFlowMock.resolveCurrentAccountState.mockResolvedValue({
      kind: 'missing-profile',
      user,
    });
    userProfileServiceMock.getStudentRegistrationDraft.mockResolvedValue({
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: 'Jane Draft',
      institutionalId: 'STU-2026-0001',
      policyAcceptedAt: Timestamp.now(),
    });
    authFlowMock.createPendingStudentProfileForCurrentUser.mockRejectedValueOnce({
      code: 'unavailable',
    });

    const fixture = TestBed.createComponent(AccountRecoveryComponent);
    await fixture.componentInstance.ngOnInit();

    expect(fixture.componentInstance.savedDraftInstitutionalId()).toBe('STU-2026-0001');
    expect(fixture.componentInstance.errorMessage()).toBe('Unable to complete profile setup.');
    // DOM assertion omitted: change detection is not being tested here.

    authFlowMock.createPendingStudentProfileForCurrentUser.mockResolvedValueOnce({
      uid: 'u1',
      status: 'pending',
    });
    await fixture.componentInstance.onCreatePendingStudentProfile();
    expect(router.navigate).toHaveBeenCalledWith(['/pending-approval']);
  });
});
