import { Auth } from 'firebase-admin/auth';
import {
  DocumentData,
  DocumentReference,
  FieldValue,
  Firestore,
  Transaction,
} from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { AuthenticatedAdminContext } from '../auth/assert-admin';
import { adminAuth, adminFirestore } from '../config/firebase-admin';
import {
  STUDENT_NUMBERS_COUNTER_PATH,
  allocateStudentNumberInTransaction,
} from './student-number';
import {
  AdminAuditAction,
  AdminAuditLogRecord,
  AdminUserMutationResult,
  UserRole,
  UserStatus,
  isUserRole,
  isUserStatus,
} from './user-admin.types';

export const ADMIN_AUDIT_LOGS_COLLECTION = 'adminAuditLogs';
const MAX_REASON_LENGTH = 500;
const MIN_REQUIRED_REASON_LENGTH = 3;

export interface UserAdminServiceDeps {
  firestore: Pick<Firestore, 'doc' | 'collection' | 'runTransaction'>;
  auth: Pick<Auth, 'revokeRefreshTokens'>;
  now?: () => Date;
}

interface ParsedTargetProfile {
  uid: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  studentNumber: string | null;
  institutionalId: string | null;
}

export function validateTargetUid(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new HttpsError('invalid-argument', 'targetUid must be a string.');
  }

  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128 || trimmed.includes('/')) {
    throw new HttpsError(
      'invalid-argument',
      'targetUid must be a valid non-empty user ID.'
    );
  }

  return trimmed;
}

export function validateOptionalReason(raw: unknown): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    throw new HttpsError('invalid-argument', 'reason must be a string.');
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.length > MAX_REASON_LENGTH) {
    throw new HttpsError(
      'invalid-argument',
      `reason must be ${MAX_REASON_LENGTH} characters or fewer.`
    );
  }

  return trimmed;
}

export function validateRequiredReason(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new HttpsError('invalid-argument', 'A suspension reason is required.');
  }

  const trimmed = raw.trim();
  if (trimmed.length < MIN_REQUIRED_REASON_LENGTH) {
    throw new HttpsError(
      'invalid-argument',
      `reason must be at least ${MIN_REQUIRED_REASON_LENGTH} characters.`
    );
  }

  if (trimmed.length > MAX_REASON_LENGTH) {
    throw new HttpsError(
      'invalid-argument',
      `reason must be ${MAX_REASON_LENGTH} characters or fewer.`
    );
  }

  return trimmed;
}

export class UserAdminService {
  private readonly firestore: Pick<
    Firestore,
    'doc' | 'collection' | 'runTransaction'
  >;
  private readonly auth: Pick<Auth, 'revokeRefreshTokens'>;
  private readonly now: () => Date;

  constructor(
    deps: UserAdminServiceDeps = {
      firestore: adminFirestore,
      auth: adminAuth,
      now: () => new Date(),
    }
  ) {
    this.firestore = deps.firestore;
    this.auth = deps.auth;
    this.now = deps.now ?? (() => new Date());
  }

  async approveStudent(
    actor: AuthenticatedAdminContext,
    rawTargetUid: unknown,
    rawInstitutionalIdReviewed?: unknown
  ): Promise<AdminUserMutationResult> {
    const targetUid = validateTargetUid(rawTargetUid);
    if (
      rawInstitutionalIdReviewed !== undefined &&
      typeof rawInstitutionalIdReviewed !== 'boolean'
    ) {
      throw new HttpsError(
        'invalid-argument',
        'institutionalIdReviewed must be a boolean.'
      );
    }

    const targetRef = this.firestore.doc(`users/${targetUid}`);
    const counterRef = this.firestore.doc(STUDENT_NUMBERS_COUNTER_PATH);
    const auditRef = this.firestore.collection(ADMIN_AUDIT_LOGS_COLLECTION).doc();

    return this.firestore.runTransaction(async (tx) => {
      const targetSnap = await tx.get(targetRef);
      const counterSnap = await tx.get(counterRef);

      const target = this.requireTargetProfile(targetUid, targetSnap);

      if (target.role !== 'student') {
        throw new HttpsError(
          'failed-precondition',
          'Only student registrations can be approved with approveStudent.'
        );
      }

      if (target.status !== 'pending') {
        throw new HttpsError(
          'failed-precondition',
          `Cannot approve student whose account status is "${target.status}".`
        );
      }

      if (target.institutionalId && rawInstitutionalIdReviewed !== true) {
        throw new HttpsError(
          'failed-precondition',
          'Explicit institutional ID review confirmation is required before approving this student.'
        );
      }

      let studentNumber = target.studentNumber;
      if (!studentNumber) {
        const allocation = allocateStudentNumberInTransaction(
          tx,
          counterRef,
          counterSnap,
          this.now()
        );
        studentNumber = allocation.studentNumber;
      }

      const idVerified = Boolean(
        target.institutionalId && rawInstitutionalIdReviewed === true
      );

      tx.update(targetRef, {
        status: 'approved',
        studentNumber,
        institutionalIdVerified: idVerified,
        institutionalIdVerifiedAt: idVerified
          ? FieldValue.serverTimestamp()
          : null,
        institutionalIdVerifiedBy: idVerified ? actor.uid : null,
        updatedAt: FieldValue.serverTimestamp(),
      });

      this.writeAuditLog(tx, auditRef, {
        action: 'APPROVE_STUDENT',
        actor,
        target,
        newRole: target.role,
        newStatus: 'approved',
        assignedStudentNumber: studentNumber,
        reason: null,
      });

      return {
        ok: true,
        uid: targetUid,
        role: target.role,
        status: 'approved',
        studentNumber,
        auditLogId: auditRef.id,
      };
    });
  }

  async rejectStudent(
    actor: AuthenticatedAdminContext,
    rawTargetUid: unknown,
    rawReason?: unknown
  ): Promise<AdminUserMutationResult> {
    const targetUid = validateTargetUid(rawTargetUid);
    const reason = validateOptionalReason(rawReason);
    const targetRef = this.firestore.doc(`users/${targetUid}`);
    const auditRef = this.firestore.collection(ADMIN_AUDIT_LOGS_COLLECTION).doc();

    return this.firestore.runTransaction(async (tx) => {
      const targetSnap = await tx.get(targetRef);
      const target = this.requireTargetProfile(targetUid, targetSnap);

      if (target.role !== 'student') {
        throw new HttpsError(
          'failed-precondition',
          'Only student registrations can be rejected with rejectStudent.'
        );
      }

      if (target.status !== 'pending') {
        throw new HttpsError(
          'failed-precondition',
          `Cannot reject student whose account status is "${target.status}".`
        );
      }

      tx.update(targetRef, {
        status: 'rejected',
        updatedAt: FieldValue.serverTimestamp(),
      });

      this.writeAuditLog(tx, auditRef, {
        action: 'REJECT_STUDENT',
        actor,
        target,
        newRole: target.role,
        newStatus: 'rejected',
        assignedStudentNumber: null,
        reason,
      });

      return {
        ok: true,
        uid: targetUid,
        role: target.role,
        status: 'rejected',
        studentNumber: target.studentNumber,
        auditLogId: auditRef.id,
      };
    });
  }

  async suspendUser(
    actor: AuthenticatedAdminContext,
    rawTargetUid: unknown,
    rawReason: unknown
  ): Promise<AdminUserMutationResult> {
    const targetUid = validateTargetUid(rawTargetUid);
    const reason = validateRequiredReason(rawReason);

    if (actor.uid === targetUid) {
      throw new HttpsError(
        'failed-precondition',
        'Administrators cannot suspend their own account.'
      );
    }

    const targetRef = this.firestore.doc(`users/${targetUid}`);
    const auditRef = this.firestore.collection(ADMIN_AUDIT_LOGS_COLLECTION).doc();

    const result = await this.firestore.runTransaction(async (tx) => {
      const targetSnap = await tx.get(targetRef);
      const target = this.requireTargetProfile(targetUid, targetSnap);

      if (target.role === 'admin') {
        throw new HttpsError(
          'permission-denied',
          'Administrator accounts cannot be suspended via standard user management.'
        );
      }

      if (target.status !== 'approved') {
        throw new HttpsError(
          'failed-precondition',
          `Only approved accounts can be suspended (current status: "${target.status}").`
        );
      }

      tx.update(targetRef, {
        status: 'suspended',
        updatedAt: FieldValue.serverTimestamp(),
      });

      this.writeAuditLog(tx, auditRef, {
        action: 'SUSPEND_USER',
        actor,
        target,
        newRole: target.role,
        newStatus: 'suspended',
        assignedStudentNumber: null,
        reason,
      });

      return {
        ok: true as const,
        uid: targetUid,
        role: target.role,
        status: 'suspended' as const,
        studentNumber: target.studentNumber,
        auditLogId: auditRef.id,
      };
    });

    // Best-effort refresh token revocation without disabling Auth login so
    // suspended users can still sign in to view the /account-suspended notice.
    try {
      await this.auth.revokeRefreshTokens(targetUid);
    } catch {
      // Non-fatal if user Auth record lacks active tokens in test/emulator.
    }

    return result;
  }

  async restoreUser(
    actor: AuthenticatedAdminContext,
    rawTargetUid: unknown,
    rawReason?: unknown
  ): Promise<AdminUserMutationResult> {
    const targetUid = validateTargetUid(rawTargetUid);
    const reason = validateOptionalReason(rawReason);
    const targetRef = this.firestore.doc(`users/${targetUid}`);
    const auditRef = this.firestore.collection(ADMIN_AUDIT_LOGS_COLLECTION).doc();

    return this.firestore.runTransaction(async (tx) => {
      const targetSnap = await tx.get(targetRef);
      const target = this.requireTargetProfile(targetUid, targetSnap);

      if (target.status !== 'suspended') {
        throw new HttpsError(
          'failed-precondition',
          `Only suspended accounts can be restored (current status: "${target.status}").`
        );
      }

      tx.update(targetRef, {
        status: 'approved',
        updatedAt: FieldValue.serverTimestamp(),
      });

      this.writeAuditLog(tx, auditRef, {
        action: 'RESTORE_USER',
        actor,
        target,
        newRole: target.role,
        newStatus: 'approved',
        assignedStudentNumber: null,
        reason,
      });

      return {
        ok: true,
        uid: targetUid,
        role: target.role,
        status: 'approved',
        studentNumber: target.studentNumber,
        auditLogId: auditRef.id,
      };
    });
  }

  async promoteToInstructor(
    actor: AuthenticatedAdminContext,
    rawTargetUid: unknown,
    rawReason?: unknown
  ): Promise<AdminUserMutationResult> {
    const targetUid = validateTargetUid(rawTargetUid);
    const reason = validateOptionalReason(rawReason);

    if (actor.uid === targetUid) {
      throw new HttpsError(
        'failed-precondition',
        'Administrators cannot change their own role.'
      );
    }

    const targetRef = this.firestore.doc(`users/${targetUid}`);
    const auditRef = this.firestore.collection(ADMIN_AUDIT_LOGS_COLLECTION).doc();

    return this.firestore.runTransaction(async (tx) => {
      const targetSnap = await tx.get(targetRef);
      const target = this.requireTargetProfile(targetUid, targetSnap);

      if (target.role !== 'student') {
        throw new HttpsError(
          'failed-precondition',
          `Only student accounts can be promoted to instructor (current role: "${target.role}").`
        );
      }

      if (target.status !== 'approved') {
        throw new HttpsError(
          'failed-precondition',
          `Only approved students can be promoted to instructor (current status: "${target.status}").`
        );
      }

      tx.update(targetRef, {
        role: 'instructor',
        updatedAt: FieldValue.serverTimestamp(),
      });

      this.writeAuditLog(tx, auditRef, {
        action: 'PROMOTE_TO_INSTRUCTOR',
        actor,
        target,
        newRole: 'instructor',
        newStatus: target.status,
        assignedStudentNumber: null,
        reason,
      });

      return {
        ok: true,
        uid: targetUid,
        role: 'instructor',
        status: target.status,
        studentNumber: target.studentNumber,
        auditLogId: auditRef.id,
      };
    });
  }

  private requireTargetProfile(
    targetUid: string,
    snapshot: { exists: boolean; data(): DocumentData | undefined }
  ): ParsedTargetProfile {
    if (!snapshot.exists) {
      throw new HttpsError('not-found', `User profile "${targetUid}" was not found.`);
    }

    const data = snapshot.data() ?? {};
    const role = data['role'];
    const status = data['status'];

    if (!isUserRole(role) || !isUserStatus(status)) {
      throw new HttpsError(
        'failed-precondition',
        'Target user profile has an invalid role or status.'
      );
    }

    return {
      uid: targetUid,
      email: typeof data['email'] === 'string' ? data['email'] : '',
      role,
      status,
      studentNumber:
        typeof data['studentNumber'] === 'string' ? data['studentNumber'] : null,
      institutionalId:
        typeof data['institutionalId'] === 'string' ? data['institutionalId'] : null,
    };
  }

  private writeAuditLog(
    tx: Pick<Transaction, 'set'>,
    auditRef: DocumentReference,
    params: {
      action: AdminAuditAction;
      actor: AuthenticatedAdminContext;
      target: ParsedTargetProfile;
      newRole: UserRole;
      newStatus: UserStatus;
      assignedStudentNumber: string | null;
      reason: string | null;
    }
  ): void {
    const entry: AdminAuditLogRecord = {
      logId: auditRef.id,
      action: params.action,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      targetUid: params.target.uid,
      targetEmail: params.target.email,
      previousRole: params.target.role,
      newRole: params.newRole,
      previousStatus: params.target.status,
      newStatus: params.newStatus,
      assignedStudentNumber: params.assignedStudentNumber,
      reason: params.reason,
      createdAt: FieldValue.serverTimestamp(),
    };

    tx.set(auditRef, entry);
  }
}
