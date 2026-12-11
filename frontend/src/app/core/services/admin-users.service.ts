import { Injectable, InjectionToken, inject } from '@angular/core';
import {
  Firestore,
  QueryConstraint,
  Timestamp,
  doc,
  collection,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';

import {
  UserProfile,
  UserRole,
  UserStatus,
  isUserRole,
  isUserStatus,
} from '../models/user.model';

export interface AdminUserFilter {
  role?: UserRole | 'all';
  status?: UserStatus | 'all';
}

export interface AdminUserMutationResult {
  ok: true;
  uid: string;
  role: UserRole;
  status: UserStatus;
  studentNumber: string | null;
  auditLogId: string;
}

export interface AdminUsersGateway {
  listUserDocs(filter: AdminUserFilter): Promise<Array<{ id: string; data: Record<string, unknown> }>>;
  callFunction<TReq, TRes>(name: string, payload: TReq): Promise<TRes>;
}

export const ADMIN_USERS_GATEWAY = new InjectionToken<AdminUsersGateway>(
  'ADMIN_USERS_GATEWAY'
);

@Injectable({
  providedIn: 'root',
})
export class AdminUsersService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly functions = inject(Functions);
  private readonly customGateway = inject(ADMIN_USERS_GATEWAY, { optional: true });

  async listUsers(filter: AdminUserFilter = {}): Promise<UserProfile[]> {
    const rawDocs = this.customGateway
      ? await this.customGateway.listUserDocs(filter)
      : await this.queryUsersFromFirestore(filter);

    return rawDocs
      .map((entry) => this.parseProfile(entry.id, entry.data))
      .filter((profile): profile is UserProfile => profile !== null);
  }

  approveStudent(
    targetUid: string,
    institutionalIdReviewed = false
  ): Promise<AdminUserMutationResult> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) return Promise.reject(new Error('Your session has expired. Please sign in again.'));
    const userRef = doc(this.firestore, 'users', targetUid);
    const counterRef = doc(this.firestore, 'systemCounters', 'studentNumbers');
    return runTransaction(this.firestore, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const counterSnap = await transaction.get(counterRef);
      if (!userSnap.exists() || userSnap.data()['role'] !== 'student' || userSnap.data()['status'] !== 'pending') {
        throw new Error('Only pending student registrations can be approved.');
      }
      const user = userSnap.data();
      const counter = counterSnap.exists() ? counterSnap.data() : {};
      const year = new Date().getUTCFullYear();
      const sequence = (counter['year'] === year && Number.isInteger(counter['lastSequence']) ? counter['lastSequence'] : 0) + 1;
      const studentNumber = typeof user['studentNumber'] === 'string'
        ? user['studentNumber']
        : `LM-${year}-${String(sequence).padStart(5, '0')}`;
      const idVerified = Boolean(user['institutionalId'] && institutionalIdReviewed);
      if (!user['studentNumber']) {
        transaction.set(counterRef, { year, lastSequence: sequence, updatedAt: serverTimestamp() });
      }
      transaction.update(userRef, {
        status: 'approved', studentNumber,
        institutionalIdVerified: idVerified,
        institutionalIdVerifiedAt: idVerified ? serverTimestamp() : null,
        institutionalIdVerifiedBy: idVerified ? adminUid : null,
        reviewedAt: serverTimestamp(), reviewedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, uid: targetUid, role: 'student', status: 'approved', studentNumber, auditLogId: '' };
    });
  }

  async rejectStudent(
    targetUid: string,
    reason?: string
  ): Promise<AdminUserMutationResult> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) return Promise.reject(new Error('Your session has expired. Please sign in again.'));
    const userRef = doc(this.firestore, 'users', targetUid);
    await updateDoc(userRef, {
      status: 'rejected', reviewedAt: serverTimestamp(), reviewedBy: adminUid,
      updatedAt: serverTimestamp(), ...(reason?.trim() ? { rejectionReason: reason.trim() } : {}),
    });
    return { ok: true, uid: targetUid, role: 'student', status: 'rejected', studentNumber: null, auditLogId: '' };
  }

  suspendUser(
    targetUid: string,
    reason: string
  ): Promise<AdminUserMutationResult> {
    return this.invokeCallable<
      { targetUid: string; reason: string },
      AdminUserMutationResult
    >('suspendUser', {
      targetUid,
      reason: reason.trim(),
    });
  }

  restoreUser(
    targetUid: string,
    reason?: string
  ): Promise<AdminUserMutationResult> {
    return this.invokeCallable<
      { targetUid: string; reason?: string },
      AdminUserMutationResult
    >('restoreUser', {
      targetUid,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    });
  }

  promoteToInstructor(
    targetUid: string,
    reason?: string
  ): Promise<AdminUserMutationResult> {
    return this.invokeCallable<
      { targetUid: string; reason?: string },
      AdminUserMutationResult
    >('promoteToInstructor', {
      targetUid,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    });
  }

  mapError(error: unknown): string {
    const code = this.extractErrorCode(error);
    const message = this.extractErrorMessage(error);

    switch (code) {
      case 'functions/unauthenticated':
      case 'unauthenticated':
        return 'Your session has expired. Please sign in again.';
      case 'functions/permission-denied':
      case 'permission-denied':
        return message || 'You do not have permission to perform this administrative action.';
      case 'functions/failed-precondition':
      case 'failed-precondition':
        return message || 'This account is not eligible for the requested action.';
      case 'functions/invalid-argument':
      case 'invalid-argument':
        return message || 'Please check your input and try again.';
      case 'functions/not-found':
      case 'not-found':
        return 'The selected user profile could not be found.';
      case 'functions/unavailable':
      case 'unavailable':
        return 'Admin service is temporarily unavailable. Check your connection and retry.';
      default:
        if (message && !message.includes('FirebaseError')) {
          return message;
        }
        return 'Unable to complete the administrative request. Please try again.';
    }
  }

  private async queryUsersFromFirestore(
    filter: AdminUserFilter
  ): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
    const constraints: QueryConstraint[] = [];

    if (filter.role && filter.role !== 'all') {
      constraints.push(where('role', '==', filter.role));
    }

    if (filter.status && filter.status !== 'all') {
      constraints.push(where('status', '==', filter.status));
    }

    constraints.push(orderBy('createdAt', 'desc'));

    const usersQuery = query(collection(this.firestore, 'users'), ...constraints);
    const snapshot = await getDocs(usersQuery);

    return snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      data: docSnap.data() as Record<string, unknown>,
    }));
  }

  private async invokeCallable<TReq, TRes>(
    name: string,
    payload: TReq
  ): Promise<TRes> {
    if (this.customGateway) {
      return this.customGateway.callFunction<TReq, TRes>(name, payload);
    }

    const callable = httpsCallable<TReq, TRes>(this.functions, name);
    const response = await callable(payload);
    return response.data;
  }

  private parseProfile(
    id: string,
    raw: Record<string, unknown>
  ): UserProfile | null {
    const role = raw['role'];
    const status = raw['status'];
    if (!isUserRole(role) || !isUserStatus(status)) {
      return null;
    }

    const now = Timestamp.now();
    return {
      uid: typeof raw['uid'] === 'string' ? raw['uid'] : id,
      email: typeof raw['email'] === 'string' ? raw['email'] : '',
      displayName: typeof raw['displayName'] === 'string' ? raw['displayName'] : '',
      role,
      status,
      studentNumber:
        typeof raw['studentNumber'] === 'string' ? raw['studentNumber'] : null,
      institutionalId:
        typeof raw['institutionalId'] === 'string' ? raw['institutionalId'] : null,
      institutionalIdVerified: raw['institutionalIdVerified'] === true,
      institutionalIdVerifiedAt:
        raw['institutionalIdVerifiedAt'] instanceof Timestamp
          ? raw['institutionalIdVerifiedAt']
          : null,
      institutionalIdVerifiedBy:
        typeof raw['institutionalIdVerifiedBy'] === 'string'
          ? raw['institutionalIdVerifiedBy']
          : null,
      registrationPolicyAcceptedAt:
        raw['registrationPolicyAcceptedAt'] instanceof Timestamp
          ? raw['registrationPolicyAcceptedAt']
          : null,
      createdAt: raw['createdAt'] instanceof Timestamp ? raw['createdAt'] : now,
      updatedAt: raw['updatedAt'] instanceof Timestamp ? raw['updatedAt'] : now,
    };
  }

  private extractErrorCode(error: unknown): string | null {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: unknown }).code;
      return typeof code === 'string' ? code : null;
    }
    return null;
  }

  private extractErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    if (typeof error === 'object' && error !== null && 'message' in error) {
      const msg = (error as { message?: unknown }).message;
      return typeof msg === 'string' ? msg : '';
    }
    return '';
  }
}
