import { FieldValue } from 'firebase-admin/firestore';

export const USER_ROLES = ['student', 'instructor', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'suspended',
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export type AdminAuditAction =
  | 'APPROVE_STUDENT'
  | 'REJECT_STUDENT'
  | 'SUSPEND_USER'
  | 'RESTORE_USER'
  | 'PROMOTE_TO_INSTRUCTOR';

export interface TargetUidInput {
  targetUid: string;
}

export interface ApproveStudentInput {
  targetUid: string;
  institutionalIdReviewed?: boolean;
}

export interface TargetWithOptionalReasonInput {
  targetUid: string;
  reason?: string;
}

export interface TargetWithRequiredReasonInput {
  targetUid: string;
  reason: string;
}

export interface AdminUserMutationResult {
  ok: true;
  uid: string;
  role: UserRole;
  status: UserStatus;
  studentNumber: string | null;
  auditLogId: string;
}

export interface AdminAuditLogRecord {
  logId: string;
  action: AdminAuditAction;
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
  previousRole: UserRole;
  newRole: UserRole;
  previousStatus: UserStatus;
  newStatus: UserStatus;
  assignedStudentNumber: string | null;
  reason: string | null;
  createdAt: FieldValue;
}

export function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === 'string' &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}

export function isUserStatus(value: unknown): value is UserStatus {
  return (
    typeof value === 'string' &&
    (USER_STATUSES as readonly string[]).includes(value)
  );
}
