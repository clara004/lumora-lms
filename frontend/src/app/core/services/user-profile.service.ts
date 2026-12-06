import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  Timestamp,
  doc,
  docData,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@angular/fire/firestore';
import { Observable, map } from 'rxjs';

import {
  CreateStudentProfilePayload,
  UpdateDisplayNamePayload,
  UserProfile,
  isUserRole,
  isUserStatus,
} from '../models/user.model';

export interface CreatePendingStudentProfileInput {
  uid: string;
  email: string;
  displayName: string;
}

@Injectable({
  providedIn: 'root',
})
export class UserProfileService {
  private readonly firestore = inject(Firestore);

  /**
   * Builds the exact 8-field payload required by firestore.rules on /users/{uid} create.
   * Role is strictly fixed to 'student', status to 'pending', and studentNumber to null.
   */
  buildPendingStudentProfilePayload(
    input: CreatePendingStudentProfileInput
  ): CreateStudentProfilePayload {
    const uid = input.uid.trim();
    const email = input.email.trim();
    const displayName = input.displayName.trim();

    if (!uid) {
      throw new Error('User ID is required to create a profile.');
    }
    if (!email) {
      throw new Error('A verified email address is required to create a profile.');
    }
    if (!displayName || displayName.length > 100) {
      throw new Error('Display name must be between 1 and 100 characters.');
    }

    return {
      uid,
      email,
      displayName,
      role: 'student',
      status: 'pending',
      studentNumber: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  /**
   * Reads /users/{uid} from Firestore and validates expected role/status types.
   * Returns null if the document does not exist.
   */
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const profileRef = doc(this.firestore, 'users', uid);
    const snapshot = await getDoc(profileRef);

    if (!snapshot.exists()) {
      return null;
    }

    return this.parseUserProfile(snapshot.id, snapshot.data());
  }

  observeUserProfile(uid: string): Observable<UserProfile | null> {
    const profileRef = doc(this.firestore, 'users', uid);
    return docData(profileRef).pipe(
      map((data) => (data ? this.parseUserProfile(uid, data) : null))
    );
  }

  /**
   * Creates a pending student profile in Firestore only if one does not already exist.
   * Safe for retries after email verification.
   */
  async createPendingStudentProfile(
    input: CreatePendingStudentProfileInput
  ): Promise<UserProfile> {
    const existing = await this.getUserProfile(input.uid);
    if (existing) {
      return existing;
    }

    const payload = this.buildPendingStudentProfilePayload(input);
    const profileRef = doc(this.firestore, 'users', payload.uid);
    await setDoc(profileRef, payload);

    const created = await this.getUserProfile(payload.uid);
    if (!created) {
      throw new Error('Profile was submitted but could not be reloaded. Please retry.');
    }
    return created;
  }

  async updateDisplayName(uid: string, displayName: string): Promise<void> {
    const trimmedName = displayName.trim();
    if (!trimmedName || trimmedName.length > 100) {
      throw new Error('Display name must be between 1 and 100 characters.');
    }

    const payload: UpdateDisplayNamePayload = {
      displayName: trimmedName,
      updatedAt: serverTimestamp(),
    };

    const profileRef = doc(this.firestore, 'users', uid);
    await updateDoc(profileRef, { ...payload });
  }

  mapFirestoreError(error: unknown): string {
    const code = this.extractErrorCode(error);

    switch (code) {
      case 'permission-denied':
        return 'Permission denied while accessing your profile. Confirm your email is verified and try again.';
      case 'unavailable':
        return 'Unable to reach Lumora servers right now. Please check your connection and retry.';
      case 'not-found':
        return 'Your user profile was not found.';
      default:
        if (error instanceof Error && error.message && !error.message.includes('FirebaseError')) {
          return error.message;
        }
        return 'Unable to complete the profile request. Please try again.';
    }
  }

  private parseUserProfile(uid: string, raw: Record<string, unknown>): UserProfile {
    const role = raw['role'];
    const status = raw['status'];

    if (!isUserRole(role) || !isUserStatus(status)) {
      throw new Error('User profile contains an unrecognized role or account status.');
    }

    const email = typeof raw['email'] === 'string' ? raw['email'] : '';
    const displayName = typeof raw['displayName'] === 'string' ? raw['displayName'] : '';
    const studentNumber =
      typeof raw['studentNumber'] === 'string' ? raw['studentNumber'] : null;
    const now = Timestamp.now();
    const createdAt = raw['createdAt'] instanceof Timestamp ? raw['createdAt'] : now;
    const updatedAt = raw['updatedAt'] instanceof Timestamp ? raw['updatedAt'] : now;

    return {
      uid: typeof raw['uid'] === 'string' ? raw['uid'] : uid,
      email,
      displayName,
      role,
      status,
      studentNumber,
      createdAt,
      updatedAt,
    };
  }

  private extractErrorCode(error: unknown): string | null {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: unknown }).code;
      return typeof code === 'string' ? code : null;
    }
    return null;
  }
}
