import { TestBed } from '@angular/core/testing';
import { Auth, User, UserCredential } from '@angular/fire/auth';

import {
  AuthService,
  FIREBASE_AUTH_GATEWAY,
  FirebaseAuthGateway,
} from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let mockAuth: { currentUser: User | null; authStateReady: ReturnType<typeof vi.fn> };
  let gateway: FirebaseAuthGateway;

  beforeEach(() => {
    const fakeUser = {
      uid: 'user-1',
      email: 'student@example.com',
      displayName: null,
      emailVerified: false,
    } as unknown as User;

    mockAuth = {
      currentUser: fakeUser,
      authStateReady: vi.fn().mockResolvedValue(undefined),
    };

    gateway = {
      createUserWithEmailAndPassword: vi.fn().mockResolvedValue({
        user: fakeUser,
      } as UserCredential),
      signInWithEmailAndPassword: vi.fn().mockResolvedValue({
        user: fakeUser,
      } as UserCredential),
      signOut: vi.fn().mockResolvedValue(undefined),
      sendEmailVerification: vi.fn().mockResolvedValue(undefined),
      updateProfile: vi.fn().mockResolvedValue(undefined),
      reload: vi.fn().mockResolvedValue(undefined),
      getIdToken: vi.fn().mockResolvedValue('fresh-token'),
    };

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: Auth, useValue: mockAuth },
        { provide: FIREBASE_AUTH_GATEWAY, useValue: gateway },
      ],
    });

    service = TestBed.inject(AuthService);
  });

  it('registers a student, sets displayName, and sends verification email', async () => {
    const result = await service.registerWithEmail(
      ' student@example.com ',
      'Password123!',
      ' Jane Doe '
    );

    expect(gateway.createUserWithEmailAndPassword).toHaveBeenCalledWith(
      mockAuth as unknown as Auth,
      'student@example.com',
      'Password123!'
    );
    expect(gateway.updateProfile).toHaveBeenCalledWith(result.user, {
      displayName: 'Jane Doe',
    });
    expect(gateway.sendEmailVerification).toHaveBeenCalledWith(result.user);
    expect(result.verificationSent).toBe(true);
  });

  it('reports verificationSent=false if verification email sending fails after account creation', async () => {
    vi.mocked(gateway.sendEmailVerification).mockRejectedValueOnce(
      new Error('network error')
    );

    const result = await service.registerWithEmail(
      'student@example.com',
      'Password123!',
      'Jane Doe'
    );

    expect(result.user.uid).toBe('user-1');
    expect(result.verificationSent).toBe(false);
  });

  it('rejects empty display name during registration', async () => {
    await expect(
      service.registerWithEmail('student@example.com', 'Password123!', '   ')
    ).rejects.toThrow(/Display name/);
    expect(gateway.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('reloads current user and forces an ID token refresh', async () => {
    const reloaded = await service.reloadCurrentUser();

    expect(mockAuth.authStateReady).toHaveBeenCalled();
    expect(gateway.reload).toHaveBeenCalledWith(mockAuth.currentUser);
    expect(gateway.getIdToken).toHaveBeenCalledWith(mockAuth.currentUser, true);
    expect(reloaded).toBe(mockAuth.currentUser);
  });

  it('maps Firebase Auth error codes to user-friendly messages', () => {
    expect(service.mapAuthError({ code: 'auth/email-already-in-use' })).toContain(
      'already exists'
    );
    expect(service.mapAuthError({ code: 'auth/invalid-credential' })).toContain(
      'Invalid email or password'
    );
    expect(service.mapAuthError({ code: 'auth/network-request-failed' })).toContain(
      'Network error'
    );
  });
});
