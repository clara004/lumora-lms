import { Injectable, InjectionToken, inject } from '@angular/core';
import {
  Auth,
  User,
  authState,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getIdToken,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from '@angular/fire/auth';
import { Observable, shareReplay } from 'rxjs';

export interface FirebaseAuthGateway {
  createUserWithEmailAndPassword: typeof createUserWithEmailAndPassword;
  deleteUser: typeof deleteUser;
  signInWithEmailAndPassword: typeof signInWithEmailAndPassword;
  signOut: typeof signOut;
  sendEmailVerification: typeof sendEmailVerification;
  sendPasswordResetEmail: typeof sendPasswordResetEmail;
  setPersistence: typeof setPersistence;
  updateProfile: typeof updateProfile;
  reload: typeof reload;
  getIdToken: typeof getIdToken;
}

export const FIREBASE_AUTH_GATEWAY = new InjectionToken<FirebaseAuthGateway>(
  'FIREBASE_AUTH_GATEWAY',
  {
    providedIn: 'root',
    factory: () => ({
      createUserWithEmailAndPassword,
      deleteUser,
      signInWithEmailAndPassword,
      signOut,
      sendEmailVerification,
      sendPasswordResetEmail,
      setPersistence,
      updateProfile,
      reload,
      getIdToken,
    }),
  }
);

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly auth = inject(Auth);
  private readonly gateway = inject(FIREBASE_AUTH_GATEWAY);

  /**
   * Emits the current Firebase Auth user whenever authentication state changes.
   */
  readonly authState$: Observable<User | null> = authState(this.auth).pipe(
    shareReplay({ bufferSize: 1, refCount: true })
  );

  get currentUser(): User | null {
    return this.auth.currentUser;
  }

  /**
   * Waits until Firebase Auth finishes restoring any persisted session.
   */
  async waitForAuthReady(): Promise<User | null> {
    await this.auth.authStateReady();
    return this.auth.currentUser;
  }

  /**
   * Registers a new student Firebase Authentication account and sends a verification email.
   * Does not write any Firestore profile prior to email verification.
   */
  async registerWithEmail(
    email: string,
    password: string,
    displayName: string
  ): Promise<{ user: User; verificationSent: boolean }> {
    const user = await this.createAccountWithEmail(email, password, displayName);
    const verificationSent = await this.sendVerificationEmailTo(user);

    return {
      user,
      verificationSent,
    };
  }

  async createAccountWithEmail(email: string, password: string, displayName: string): Promise<User> {
    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();
    if (!trimmedEmail) {
      throw new Error('Email address is required.');
    }
    if (!trimmedName || trimmedName.length > 100) {
      throw new Error('Display name must be between 1 and 100 characters.');
    }

    const credential = await this.gateway.createUserWithEmailAndPassword(
      this.auth,
      trimmedEmail,
      password
    );
    try {
      await this.gateway.updateProfile(credential.user, { displayName: trimmedName });
    } catch {
      // The verified profile setup can still use the name saved in the registration draft.
    }
    return credential.user;
  }

  async sendVerificationEmailTo(user: User): Promise<boolean> {
    try {
      await this.gateway.sendEmailVerification(user);
      return true;
    } catch {
      return false;
    }
  }

  async deleteCurrentAccount(user: User): Promise<void> {
    if (this.auth.currentUser?.uid !== user.uid) {
      throw new Error('The account created for this registration is no longer active.');
    }
    await this.gateway.deleteUser(user);
  }

  async signInWithEmail(
    email: string,
    password: string,
    rememberCredentials = true
  ): Promise<User> {
    await this.gateway.setPersistence(
      this.auth,
      rememberCredentials ? browserLocalPersistence : browserSessionPersistence
    );
    const credential = await this.gateway.signInWithEmailAndPassword(
      this.auth,
      email.trim(),
      password
    );
    return credential.user;
  }

  async sendPasswordReset(email: string): Promise<void> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      throw new Error('Enter your university email address first.');
    }
    await this.gateway.sendPasswordResetEmail(this.auth, trimmedEmail);
  }

  async signOut(): Promise<void> {
    await this.gateway.signOut(this.auth);
  }

  async sendVerificationEmail(user: User | null = this.auth.currentUser): Promise<void> {
    if (!user) {
      throw new Error('You must be signed in to send a verification email.');
    }
    await this.gateway.sendEmailVerification(user);
  }

  async resendVerificationEmail(): Promise<void> {
    const user = await this.waitForAuthReady();
    if (!user) {
      throw new Error('Your session has expired. Please sign in again.');
    }
    await this.gateway.sendEmailVerification(user);
  }

  /**
   * Reloads the Firebase User from Auth servers and refreshes the ID token
   * so Firestore Security Rules immediately reflect updated email_verified claims.
   */
  async reloadCurrentUser(): Promise<User | null> {
    const user = await this.waitForAuthReady();
    if (!user) {
      return null;
    }

    await this.gateway.reload(user);
    await this.gateway.getIdToken(user, true);
    return this.auth.currentUser ?? user;
  }

  mapAuthError(error: unknown): string {
    const code = this.extractErrorCode(error);

    switch (code) {
      case 'auth/email-already-in-use':
        return 'An account with this email address already exists. Please sign in instead.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Password is too weak. Use at least 8 characters with letters and numbers.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Invalid email or password. Please check your credentials and try again.';
      case 'auth/user-disabled':
        return 'This account has been disabled in authentication. Please contact an administrator.';
      case 'auth/too-many-requests':
        return 'Too many attempts were made. Please wait a few minutes before trying again.';
      case 'auth/network-request-failed':
        return 'Network error while contacting authentication servers. Check your connection and retry.';
      case 'auth/requires-recent-login':
        return 'Please sign in again to complete this action.';
      default:
        if (error instanceof Error && error.message && !error.message.includes('Firebase:')) {
          return error.message;
        }
        return 'Authentication failed. Please try again.';
    }
  }

  mapPasswordResetError(error: unknown): string | null {
    const code = this.extractErrorCode(error);
    if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
      // Keep the response indistinguishable from a successful request so the
      // reset screen does not disclose whether an account exists or is active.
      return null;
    }
    return this.mapAuthError(error);
  }

  private extractErrorCode(error: unknown): string | null {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: unknown }).code;
      return typeof code === 'string' ? code : null;
    }
    return null;
  }
}
