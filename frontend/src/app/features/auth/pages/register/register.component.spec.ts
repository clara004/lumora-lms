import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService } from '../../../../core/services/auth.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let authServiceMock: {
    registerWithEmail: ReturnType<typeof vi.fn>;
    mapAuthError: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(async () => {
    authServiceMock = {
      registerWithEmail: vi.fn(),
      mapAuthError: vi.fn().mockReturnValue('Registration failed'),
    };

    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('rejects mismatched passwords', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    component.form.setValue({
      displayName: 'Jane Doe',
      email: 'jane@example.com',
      password: 'Password123!',
      confirmPassword: 'DifferentPassword!',
    });

    await component.onSubmit();

    expect(component.form.hasError('passwordMismatch')).toBe(true);
    expect(authServiceMock.registerWithEmail).not.toHaveBeenCalled();
  });

  it('registers student and navigates to /verify-email', async () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;

    authServiceMock.registerWithEmail.mockResolvedValue({
      user: { uid: 'u1' },
      verificationSent: true,
    });

    component.form.setValue({
      displayName: 'Jane Doe',
      email: 'jane@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });

    await component.onSubmit();

    expect(authServiceMock.registerWithEmail).toHaveBeenCalledWith(
      'jane@example.com',
      'Password123!',
      'Jane Doe'
    );
    expect(router.navigate).toHaveBeenCalledWith(['/verify-email'], {
      queryParams: undefined,
    });
  });
});
