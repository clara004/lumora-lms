import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let authServiceMock: {
    signInWithEmail: ReturnType<typeof vi.fn>;
    sendPasswordReset: ReturnType<typeof vi.fn>;
    mapAuthError: ReturnType<typeof vi.fn>;
    mapPasswordResetError: ReturnType<typeof vi.fn>;
  };
  let authFlowMock: {
    resolveCurrentAccountState: ReturnType<typeof vi.fn>;
  };
  let queryParamGet: ReturnType<typeof vi.fn>;
  let router: Router;

  beforeEach(async () => {
    authServiceMock = {
      signInWithEmail: vi.fn(),
      sendPasswordReset: vi.fn(),
      mapAuthError: vi.fn().mockReturnValue('Invalid credentials'),
      mapPasswordResetError: vi.fn().mockReturnValue('Invalid credentials'),
    };
    authFlowMock = {
      resolveCurrentAccountState: vi.fn(),
    };
    queryParamGet = vi.fn().mockReturnValue(null);

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: queryParamGet } } },
        },
        { provide: AuthService, useValue: authServiceMock },
        { provide: AuthFlowService, useValue: authFlowMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('requires valid email and password before submitting', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;

    await component.onSubmit();

    expect(component.form.invalid).toBe(true);
    expect(authServiceMock.signInWithEmail).not.toHaveBeenCalled();
  });

  it('routes unverified users to /verify-email after login', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;

    authServiceMock.signInWithEmail.mockResolvedValue({ uid: 'u1' });
    authFlowMock.resolveCurrentAccountState.mockResolvedValue({
      kind: 'unverified',
      user: { uid: 'u1', emailVerified: false },
    });

    component.form.setValue({
      email: 'student@example.com',
      password: 'Password123!',
      rememberCredentials: true,
    });

    await component.onSubmit();

    expect(authServiceMock.signInWithEmail).toHaveBeenCalledWith(
      'student@example.com',
      'Password123!',
      true
    );
    expect(router.navigate).toHaveBeenCalledWith(['/verify-email']);
  });

  it('uses the selected session preference when signing in', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    authServiceMock.signInWithEmail.mockResolvedValue({ uid: 'u1' });
    authFlowMock.resolveCurrentAccountState.mockResolvedValue({ kind: 'unauthenticated' });
    component.form.setValue({
      email: 'student@example.com',
      password: 'Password123!',
      rememberCredentials: false,
    });

    await component.onSubmit();

    expect(authServiceMock.signInWithEmail).toHaveBeenCalledWith(
      'student@example.com',
      'Password123!',
      false
    );
  });

  it('passes the requested internal redirect to account-state resolution', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    queryParamGet.mockReturnValue('/admin');
    authServiceMock.signInWithEmail.mockResolvedValue({ uid: 'u1' });
    authFlowMock.resolveCurrentAccountState.mockResolvedValue({
      kind: 'profile-ready',
      targetRoute: '/admin',
    });
    component.form.setValue({
      email: 'admin@example.com',
      password: 'Password123!',
      rememberCredentials: true,
    });

    await component.onSubmit();

    expect(authFlowMock.resolveCurrentAccountState).toHaveBeenCalledWith({
      reloadUser: true,
      preferredRedirect: '/admin',
    });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin');
  });

  it('uses resolved role and account-status destinations', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    const destinations = [
      '/student',
      '/instructor',
      '/admin',
      '/pending-approval',
      '/account-rejected',
      '/account-suspended',
    ];
    authServiceMock.signInWithEmail.mockResolvedValue({ uid: 'u1' });
    component.form.setValue({
      email: 'student@example.com',
      password: 'Password123!',
      rememberCredentials: true,
    });

    for (const targetRoute of destinations) {
      authFlowMock.resolveCurrentAccountState.mockResolvedValueOnce({
        kind: 'profile-ready',
        targetRoute,
      });
      await component.onSubmit();
    }

    for (const targetRoute of destinations) {
      expect(router.navigateByUrl).toHaveBeenCalledWith(targetRoute);
    }
  });

  it('routes missing profiles to account recovery', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    authServiceMock.signInWithEmail.mockResolvedValue({ uid: 'u1' });
    authFlowMock.resolveCurrentAccountState.mockResolvedValue({ kind: 'missing-profile' });
    component.form.setValue({
      email: 'student@example.com',
      password: 'Password123!',
      rememberCredentials: true,
    });

    await component.onSubmit();

    expect(router.navigate).toHaveBeenCalledWith(['/account-recovery']);
  });

  it('routes profile lookup errors to recovery with the error reason', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    authServiceMock.signInWithEmail.mockResolvedValue({ uid: 'u1' });
    authFlowMock.resolveCurrentAccountState.mockResolvedValue({ kind: 'profile-error' });
    component.form.setValue({
      email: 'student@example.com',
      password: 'Password123!',
      rememberCredentials: true,
    });

    await component.onSubmit();

    expect(router.navigate).toHaveBeenCalledWith(['/account-recovery'], {
      queryParams: { reason: 'profile-error' },
    });
  });

  it('maps sign-in failures to an accessible error state', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    authServiceMock.signInWithEmail.mockRejectedValue({ code: 'auth/invalid-credential' });
    component.form.setValue({
      email: 'student@example.com',
      password: 'Password123!',
      rememberCredentials: true,
    });

    await component.onSubmit();

    expect(authServiceMock.mapAuthError).toHaveBeenCalled();
    expect(component.errorMessage()).toBe('Invalid credentials');
    expect(component.isSubmitting()).toBe(false);
  });

  it('does not request a password reset for an invalid email', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;

    await component.onForgotPassword();

    expect(authServiceMock.sendPasswordReset).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('valid university email');
  });

  it('shows a confirmation after requesting a password reset', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.form.controls.email.setValue('student@example.com');
    authServiceMock.sendPasswordReset.mockResolvedValue(undefined);

    await component.onForgotPassword();

    expect(authServiceMock.sendPasswordReset).toHaveBeenCalledWith('student@example.com');
    expect(component.infoMessage()).toContain('reset link has been sent');
    expect(component.isSendingReset()).toBe(false);
  });

  it('shows reset failures and clears the loading state', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.form.controls.email.setValue('student@example.com');
    authServiceMock.sendPasswordReset.mockRejectedValue({ code: 'auth/network-request-failed' });
    authServiceMock.mapPasswordResetError.mockReturnValue('Network error. Try again.');

    await component.onForgotPassword();

    expect(component.errorMessage()).toBe('Network error. Try again.');
    expect(component.infoMessage()).toBeNull();
    expect(component.isSendingReset()).toBe(false);
  });

  it('keeps unknown-account reset responses indistinguishable from success', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    component.form.controls.email.setValue('student@example.com');
    authServiceMock.sendPasswordReset.mockRejectedValue({ code: 'auth/user-not-found' });
    authServiceMock.mapPasswordResetError.mockReturnValue(null);

    await component.onForgotPassword();

    expect(component.errorMessage()).toBeNull();
    expect(component.infoMessage()).toContain('If an account exists');
  });
});
