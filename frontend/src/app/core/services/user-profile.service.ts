import { Injectable, InjectionToken, inject } from '@angular/core';
import {
  Firestore,
  Timestamp,
  deleteDoc,
  doc,
  docData,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from '@angular/fire/firestore';
import { Observable, map } from 'rxjs';

import {
  CreateStudentProfilePayload,
  RegistrationRole,
  UpdateDisplayNamePayload,
  UserProfile,
  isUserRole,
  isUserStatus,
} from '../models/user.model';

export interface CreatePendingStudentProfileInput {
  uid: string;
  email: string;
  displayName: string;
  role?: RegistrationRole;
  institutionalId?: string | null;
  registrationPolicyAcceptedAt?: Timestamp | null;
}

export interface StudentRegistrationDraftInput {
  uid: string;
  email: string;
  displayName: string;
  institutionalId: string;
  role?: RegistrationRole;
}

export interface StudentRegistrationDraft extends StudentRegistrationDraftInput {
  role?: RegistrationRole;
  policyAcceptedAt: Timestamp;
}

export interface UserProfileFirestoreGateway {
  doc: typeof doc;
  docData: typeof docData;
  getDoc: typeof getDoc;
  serverTimestamp: typeof serverTimestamp;
  setDoc: typeof setDoc;
  updateDoc: typeof updateDoc;
  deleteDoc: typeof deleteDoc;
  writeBatch: typeof writeBatch;
}

export const USER_PROFILE_FIRESTORE_GATEWAY = new InjectionToken<UserProfileFirestoreGateway>(
  'USER_PROFILE_FIRESTORE_GATEWAY',
  {
    providedIn: 'root',
    factory: () => ({
      doc,
      docData,
      getDoc,
      serverTimestamp,
      setDoc,
      updateDoc,
      deleteDoc,
      writeBatch,
    }),
  }
);

@Injectable({
  providedIn: 'root',
})
export class UserProfileService {
  private readonly firestore = inject(Firestore);
  private readonly gateway = inject(USER_PROFILE_FIRESTORE_GATEWAY);

  /**
   * Builds the exact user profile payload permitted on self-registration.
   * Privileged account fields are fixed here and by firestore.rules.
   */
  buildPendingStudentProfilePayload(
    input: CreatePendingStudentProfileInput
  ): CreateStudentProfilePayload {
    const uid = input.uid.trim();
    const email = input.email.trim();
    const displayName = input.displayName.trim();
    const institutionalId = input.institutionalId?.trim() || null;
    const role: RegistrationRole = input.role === 'instructor' ? 'instructor' : 'student';

    if (!uid) {
      throw new Error('User ID is required to create a profile.');
    }
    if (!email) {
      throw new Error('A verified email address is required to create a profile.');
    }
    if (!displayName || displayName.length > 100) {
      throw new Error('Display name must be between 1 and 100 characters.');
    }

    if (institutionalId && institutionalId.length > 100) {
      throw new Error('Institutional ID must be 100 characters or fewer.');
    }

    if (role === 'instructor' && !institutionalId) {
      throw new Error('Faculty / institutional ID is required for instructor registration.');
    }

    return {
      uid,
      email,
      displayName,
      role,
      status: 'pending',
      studentNumber: null,
      institutionalId,
      institutionalIdVerified: false,
      institutionalIdVerifiedAt: null,
      institutionalIdVerifiedBy: null,
      registrationPolicyAcceptedAt: input.registrationPolicyAcceptedAt ?? null,
      createdAt: this.gateway.serverTimestamp(),
      updatedAt: this.gateway.serverTimestamp(),
    };
  }

  buildStudentRegistrationDraftPayload(
    input: StudentRegistrationDraftInput
  ): Record<string, unknown> {
    const uid = input.uid.trim();
    const email = input.email.trim();
    const displayName = input.displayName.trim();
    const institutionalId = input.institutionalId.trim();
    const role: RegistrationRole = input.role === 'instructor' ? 'instructor' : 'student';
    if (!uid || !email) {
      throw new Error('An authenticated account and email are required to save registration.');
    }
    if (!displayName || displayName.length > 100) {
      throw new Error('Full name must be between 1 and 100 characters.');
    }
    if (!institutionalId || institutionalId.length > 100) {
      throw new Error('Enter an institutional ID of 100 characters or fewer.');
    }

    return {
      uid,
      email,
      displayName,
      institutionalId,
      role,
      policyAcceptedAt: this.gateway.serverTimestamp(),
      createdAt: this.gateway.serverTimestamp(),
      updatedAt: this.gateway.serverTimestamp(),
    };
  }

  async saveStudentRegistrationDraft(input: StudentRegistrationDraftInput): Promise<void> {
    const payload = this.buildStudentRegistrationDraftPayload(input);
    const draftRef = this.gateway.doc(this.firestore, 'registrationDrafts', input.uid.trim());
    const existing = await this.gateway.getDoc(draftRef);
    if (existing.exists()) {
      await this.gateway.updateDoc(draftRef, {
        displayName: payload['displayName'],
        institutionalId: payload['institutionalId'],
        role: payload['role'],
        updatedAt: this.gateway.serverTimestamp(),
      });
      return;
    }
    await this.gateway.setDoc(draftRef, payload);
  }

  async getStudentRegistrationDraft(uid: string): Promise<StudentRegistrationDraft | null> {
    const snapshot = await this.gateway.getDoc(
      this.gateway.doc(this.firestore, 'registrationDrafts', uid)
    );
    if (!snapshot.exists()) {
      return null;
    }
    const data = snapshot.data();
    if (
      data['uid'] !== uid ||
      typeof data['email'] !== 'string' ||
      typeof data['displayName'] !== 'string' ||
      typeof data['institutionalId'] !== 'string' ||
      !(data['policyAcceptedAt'] instanceof Timestamp)
    ) {
      throw new Error('Registration details could not be validated. Please retry registration.');
    }
    const role: RegistrationRole = data['role'] === 'instructor' ? 'instructor' : 'student';
    return {
      uid,
      email: data['email'],
      displayName: data['displayName'],
      institutionalId: data['institutionalId'],
      role,
      policyAcceptedAt: data['policyAcceptedAt'],
    };
  }

  /**
   * Reads /users/{uid} from Firestore and validates expected role/status types.
   * Returns null if the document does not exist.
   */
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const profileRef = this.gateway.doc(this.firestore, 'users', uid);
    const snapshot = await this.gateway.getDoc(profileRef);

    if (!snapshot.exists()) {
      return null;
    }

    return this.parseUserProfile(snapshot.id, snapshot.data());
  }

  observeUserProfile(uid: string): Observable<UserProfile | null> {
    const profileRef = this.gateway.doc(this.firestore, 'users', uid);
    return this.gateway.docData(profileRef).pipe(
      map((data) => (data ? this.parseUserProfile(uid, data) : null))
    );
  }

  /**
   * Creates a pending profile (student or instructor) in Firestore only if one does not already exist.
   * Safe for retries after email verification.
   */
  async createPendingStudentProfile(
    input: CreatePendingStudentProfileInput,
    registrationDraft: StudentRegistrationDraft | null = null
  ): Promise<UserProfile> {
    const existing = await this.getUserProfile(input.uid);
    if (existing) {
      if (registrationDraft) {
        try {
          await this.gateway.deleteDoc(
            this.gateway.doc(this.firestore, 'registrationDrafts', existing.uid)
          );
        } catch {
          // Best-effort cleanup if an orphaned draft remains after profile creation.
        }
      }
      return existing;
    }

    const effectiveRole: RegistrationRole =
      registrationDraft?.role === 'instructor' || input.role === 'instructor'
        ? 'instructor'
        : 'student';
    const payload = this.buildPendingStudentProfilePayload({
      ...input,
      role: effectiveRole,
    });
    const profileRef = this.gateway.doc(this.firestore, 'users', payload.uid);
    if (registrationDraft) {
      const batch = this.gateway.writeBatch(this.firestore);
      batch.set(profileRef, {
        ...payload,
        role: effectiveRole,
        email: registrationDraft.email,
        displayName: registrationDraft.displayName,
        institutionalId: registrationDraft.institutionalId,
        registrationPolicyAcceptedAt: registrationDraft.policyAcceptedAt,
      });
      batch.delete(this.gateway.doc(this.firestore, 'registrationDrafts', payload.uid));
      await batch.commit();
    } else {
      await this.gateway.setDoc(profileRef, payload);
    }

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

    const profileRef = this.gateway.doc(this.firestore, 'users', uid);
    await this.gateway.updateDoc(profileRef, { ...payload });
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
    const institutionalId =
      typeof raw['institutionalId'] === 'string' ? raw['institutionalId'] : null;
    const institutionalIdVerified = raw['institutionalIdVerified'] === true;
    const institutionalIdVerifiedAt =
      raw['institutionalIdVerifiedAt'] instanceof Timestamp
        ? raw['institutionalIdVerifiedAt']
        : null;
    const institutionalIdVerifiedBy =
      typeof raw['institutionalIdVerifiedBy'] === 'string'
        ? raw['institutionalIdVerifiedBy']
        : null;
    const registrationPolicyAcceptedAt =
      raw['registrationPolicyAcceptedAt'] instanceof Timestamp
        ? raw['registrationPolicyAcceptedAt']
        : null;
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
      institutionalId,
      institutionalIdVerified,
      institutionalIdVerifiedAt,
      institutionalIdVerifiedBy,
      registrationPolicyAcceptedAt,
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
