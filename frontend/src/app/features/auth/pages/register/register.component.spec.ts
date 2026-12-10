import { TestBed } from '@angular/core/testing';
import { User } from '@angular/fire/auth';
import { Router, provideRouter } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let authServiceMock: {
    currentUser: User | null;
    createAccountWithEmail: ReturnType<typeof vi.fn>;
    sendVerificationEmailTo: ReturnType<typeof vi.fn>;
    deleteCurrentAccount: ReturnType<typeof vi.fn>;
    mapAuthError: ReturnType<typeof vi.fn>;
  };
  let userProfileServiceMock: {
    saveStudentRegistrationDraft: ReturnType<typeof vi.fn>;
    mapFirestoreError: ReturnType<typeof vi.fn>;
  };
  let authFlowMock: {
    createPendingStudentProfileForCurrentUser: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(async () => {
    authServiceMock = {
      currentUser: null,
      createAccountWithEmail: vi.fn(),
      sendVerificationEmailTo: vi.fn().mockResolvedValue(true),
      deleteCurrentAccount: vi.fn().mockResolvedValue(undefined),
      mapAuthError: vi.fn().mockReturnValue('Registration failed'),
    };
    userProfileServiceMock = {
      saveStudentRegistrationDraft: vi.fn().mockResolvedValue(undefined),
      mapFirestoreError: vi.fn().mockReturnValue('Unable to save registration details.'),
    };
    authFlowMock = {
      createPendingStudentProfileForCurrentUser: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserProfileService, useValue: userProfileServiceMock },
        { provide: AuthFlowService, useValue: authFlowMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('requires full name, valid email, student ID, password, confirmation, and policy acceptance', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    component.form.setValue({
      displayName: '   ',
      email: 'not-an-email',
      institutionalId: '   ',
      password: 'short',
      confirmPassword: 'short',
      policyAccepted: false,
    });

    await component.onSubmit();

    expect(component.form.invalid).toBe(true);
    expect(component.form.controls.displayName.hasError('required')).toBe(true);
    expect(component.form.controls.email.hasError('email')).toBe(true);
    expect(component.form.controls.institutionalId.hasError('required')).toBe(true);
    expect(component.form.controls.password.hasError('minlength')).toBe(true);
    expect(component.form.controls.policyAccepted.hasError('required')).toBe(true);
    expect(authServiceMock.createAccountWithEmail).not.toHaveBeenCalled();
  });

  it('rejects mismatched passwords', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    component.form.setValue({
      displayName: 'Jane Doe',
      email: 'jane@university.edu',
      institutionalId: 'STU-2026-0001',
      password: 'Password123!',
      confirmPassword: 'DifferentPassword!',
      policyAccepted: true,
    });

    await component.onSubmit();

    expect(component.form.hasError('passwordMismatch')).toBe(true);
    expect(authServiceMock.createAccountWithEmail).not.toHaveBeenCalled();
  });

  it('creates Auth account, saves owner-scoped draft, sends verification email, and navigates to /verify-email', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    const fakeUser = {
      uid: 'u1',
      email: 'jane@university.edu',
      emailVerified: false,
    } as unknown as User;
    authServiceMock.createAccountWithEmail.mockResolvedValue(fakeUser);
    authServiceMock.sendVerificationEmailTo.mockResolvedValue(true);

    component.form.setValue({
      displayName: '  Jane Doe  ',
      email: '  Jane@University.edu  ',
      institutionalId: '  STU-2026-0001  ',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      policyAccepted: true,
    });

    await component.onSubmit();

    expect(authServiceMock.createAccountWithEmail).toHaveBeenCalledWith(
      'Jane@University.edu',
      'Password123!',
      '  Jane Doe  '
    );
    expect(userProfileServiceMock.saveStudentRegistrationDraft).toHaveBeenCalledWith({
      uid: 'u1',
      email: 'jane@university.edu',
      displayName: 'Jane Doe',
      institutionalId: 'STU-2026-0001',
    });
    expect(authServiceMock.sendVerificationEmailTo).toHaveBeenCalledWith(fakeUser);
    expect(router.navigate).toHaveBeenCalledWith(['/verify-email'], {
      queryParams: undefined,
    });
    expect(component.isSubmitting()).toBe(false);
  });

  it('passes sendFailed=1 when verification email delivery fails after draft creation', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    const fakeUser = {
      uid: 'u1',
      email: 'jane@university.edu',
      emailVerified: false,
    } as unknown as User;
    authServiceMock.createAccountWithEmail.mockResolvedValue(fakeUser);
    authServiceMock.sendVerificationEmailTo.mockResolvedValue(false);

    component.form.setValue({
      displayName: 'Jane Doe',
      email: 'jane@university.edu',
      institutionalId: 'STU-2026-0001',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      policyAccepted: true,
    });

    await component.onSubmit();

    expect(router.navigate).toHaveBeenCalledWith(['/verify-email'], {
      queryParams: { sendFailed: '1' },
    });
  });

  it('surfaces duplicate email and Firebase Auth failures without saving a draft', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    authServiceMock.createAccountWithEmail.mockRejectedValue({
      code: 'auth/email-already-in-use',
    });
    authServiceMock.mapAuthError.mockReturnValue(
      'An account with this email address already exists. Please sign in instead.'
    );

    component.form.setValue({
      displayName: 'Jane Doe',
      email: 'jane@university.edu',
      institutionalId: 'STU-2026-0001',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      policyAccepted: true,
    });

    await component.onSubmit();

    expect(userProfileServiceMock.saveStudentRegistrationDraft).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('already exists');
    expect(component.isSubmitting()).toBe(false);
  });

  it('rolls back the newly created Auth account if saving the registration draft fails', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    const fakeUser = {
      uid: 'u1',
      email: 'jane@university.edu',
      emailVerified: false,
    } as unknown as User;
    authServiceMock.createAccountWithEmail.mockResolvedValue(fakeUser);
    userProfileServiceMock.saveStudentRegistrationDraft.mockRejectedValue({
      code: 'unavailable',
    });

    component.form.setValue({
      displayName: 'Jane Doe',
      email: 'jane@university.edu',
      institutionalId: 'STU-2026-0001',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      policyAccepted: true,
    });

    await component.onSubmit();

    expect(authServiceMock.deleteCurrentAccount).toHaveBeenCalledWith(fakeUser);
    expect(authServiceMock.sendVerificationEmailTo).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe('Unable to save registration details.');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('reuses the active unverified Auth account on retry when prior rollback failed', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    const activeUnverified = {
      uid: 'u1',
      email: 'jane@university.edu',
      emailVerified: false,
    } as unknown as User;

    authServiceMock.createAccountWithEmail.mockResolvedValueOnce(activeUnverified);
    userProfileServiceMock.saveStudentRegistrationDraft.mockRejectedValueOnce({
      code: 'unavailable',
    });
    authServiceMock.deleteCurrentAccount.mockRejectedValueOnce(new Error('rollback failed'));

    component.form.setValue({
      displayName: 'Jane Doe',
      email: 'jane@university.edu',
      institutionalId: 'STU-2026-0001',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      policyAccepted: true,
    });

    await component.onSubmit();
    expect(component.errorMessage()).toContain('Retry this form to finish registration');

    // Simulate the active Auth session remaining signed in and user retrying.
    authServiceMock.currentUser = activeUnverified;
    userProfileServiceMock.saveStudentRegistrationDraft.mockResolvedValueOnce(undefined);
    authServiceMock.sendVerificationEmailTo.mockResolvedValueOnce(true);

    await component.onSubmit();

    expect(authServiceMock.createAccountWithEmail).toHaveBeenCalledTimes(1);
    expect(userProfileServiceMock.saveStudentRegistrationDraft).toHaveBeenCalledTimes(2);
    expect(router.navigate).toHaveBeenCalledWith(['/verify-email'], {
      queryParams: undefined,
    });
  });

  it('calculates live password strength labels across levels', () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    expect(component.passwordStrength.level).toBe(0);

    component.form.controls.password.setValue('abc');
    expect(component.passwordStrength.level).toBe(1);

    component.form.controls.password.setValue('abcdefgh');
    expect(component.passwordStrength.level).toBe(2);

    component.form.controls.password.setValue('Abcdefg1');
    expect(component.passwordStrength.level).toBe(3);

    component.form.controls.password.setValue('Abcdefghijk1!');
    expect(component.passwordStrength.level).toBe(4);
  });
});
