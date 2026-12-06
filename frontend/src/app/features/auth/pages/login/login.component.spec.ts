import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let authServiceMock: {
    signInWithEmail: ReturnType<typeof vi.fn>;
    mapAuthError: ReturnType<typeof vi.fn>;
  };
  let authFlowMock: {
    resolveCurrentAccountState: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(async () => {
    authServiceMock = {
      signInWithEmail: vi.fn(),
      mapAuthError: vi.fn().mockReturnValue('Invalid credentials'),
    };
    authFlowMock = {
      resolveCurrentAccountState: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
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
    });

    await component.onSubmit();

    expect(authServiceMock.signInWithEmail).toHaveBeenCalledWith(
      'student@example.com',
      'Password123!'
    );
    expect(router.navigate).toHaveBeenCalledWith(['/verify-email']);
  });
});
