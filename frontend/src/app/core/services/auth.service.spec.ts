import { TestBed } from '@angular/core/testing';
import {
  Auth,
  User,
  UserCredential,
  browserLocalPersistence,
  browserSessionPersistence,
} from '@angular/fire/auth';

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
      deleteUser: vi.fn().mockResolvedValue(undefined),
      signInWithEmailAndPassword: vi.fn().mockResolvedValue({
        user: fakeUser,
      } as UserCredential),
      signOut: vi.fn().mockResolvedValue(undefined),
      sendEmailVerification: vi.fn().mockResolvedValue(undefined),
      sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
      setPersistence: vi.fn().mockResolvedValue(undefined),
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

  it('creates an Auth account without sending verification before registration data is saved', async () => {
    const user = await service.createAccountWithEmail(
      ' student@example.com ',
      'Password123!',
      ' Jane Doe '
    );

    expect(user.uid).toBe('user-1');
    expect(gateway.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Jane Doe' });
    expect(gateway.sendEmailVerification).not.toHaveBeenCalled();
  });

  it('deletes only the current Auth account when registration draft persistence fails', async () => {
    const user = await service.createAccountWithEmail(
      'student@example.com',
      'Password123!',
      'Jane Doe'
    );
    await service.deleteCurrentAccount(user);
    expect(gateway.deleteUser).toHaveBeenCalledWith(user);
  });

  it('does not delete an account other than the current registration account', async () => {
    await expect(
      service.deleteCurrentAccount({ uid: 'other-user' } as User)
    ).rejects.toThrow(/no longer active/);
    expect(gateway.deleteUser).not.toHaveBeenCalled();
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

  it('uses local persistence when credentials should be remembered', async () => {
    await service.signInWithEmail('student@example.com', 'Password123!', true);

    expect(gateway.setPersistence).toHaveBeenCalledWith(
      mockAuth as unknown as Auth,
      browserLocalPersistence
    );
    expect(vi.mocked(gateway.setPersistence).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(gateway.signInWithEmailAndPassword).mock.invocationCallOrder[0]
    );
  });

  it('uses session persistence when remember credentials is unchecked', async () => {
    await service.signInWithEmail('student@example.com', 'Password123!', false);

    expect(gateway.setPersistence).toHaveBeenCalledWith(
      mockAuth as unknown as Auth,
      browserSessionPersistence
    );
  });

  it('uses local persistence by default for existing sign-in callers', async () => {
    await service.signInWithEmail('student@example.com', 'Password123!');

    expect(gateway.setPersistence).toHaveBeenCalledWith(
      mockAuth as unknown as Auth,
      browserLocalPersistence
    );
  });

  it('does not attempt sign-in when the selected persistence cannot be set', async () => {
    vi.mocked(gateway.setPersistence).mockRejectedValueOnce(new Error('storage unavailable'));

    await expect(
      service.signInWithEmail('student@example.com', 'Password123!', false)
    ).rejects.toThrow('storage unavailable');
    expect(gateway.signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('sends a password reset link to the normalized email address', async () => {
    await service.sendPasswordReset(' student@example.com ');

    expect(gateway.sendPasswordResetEmail).toHaveBeenCalledWith(
      mockAuth as unknown as Auth,
      'student@example.com'
    );
  });

  it('does not send a password reset for a blank email', async () => {
    await expect(service.sendPasswordReset('  ')).rejects.toThrow(/email address/);
    expect(gateway.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('propagates Firebase password reset errors for the UI to handle', async () => {
    const error = { code: 'auth/too-many-requests' };
    vi.mocked(gateway.sendPasswordResetEmail).mockRejectedValueOnce(error);

    await expect(service.sendPasswordReset('student@example.com')).rejects.toBe(error);
  });

  it('does not expose account existence or status in password-reset errors', () => {
    expect(service.mapPasswordResetError({ code: 'auth/user-not-found' })).toBeNull();
    expect(service.mapPasswordResetError({ code: 'auth/user-disabled' })).toBeNull();
    expect(service.mapPasswordResetError({ code: 'auth/network-request-failed' })).toContain(
      'Network error'
    );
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
