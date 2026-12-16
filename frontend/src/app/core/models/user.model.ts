import { FieldValue, Timestamp } from '@angular/fire/firestore';

export const USER_ROLES = ['student', 'instructor', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const REGISTRATION_ROLES = ['student', 'instructor'] as const;
export type RegistrationRole = (typeof REGISTRATION_ROLES)[number];

export const USER_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'suspended',
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  studentNumber: string | null;
  institutionalId: string | null;
  institutionalIdVerified: boolean;
  institutionalIdVerifiedAt: Timestamp | null;
  institutionalIdVerifiedBy: string | null;
  registrationPolicyAcceptedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Exact Firestore document shape permitted by firestore.rules on /users/{uid} create.
 */
export interface CreateStudentProfilePayload {
  uid: string;
  email: string;
  displayName: string;
  role: RegistrationRole;
  status: 'pending';
  studentNumber: null;
  institutionalId: string | null;
  institutionalIdVerified: false;
  institutionalIdVerifiedAt: null;
  institutionalIdVerifiedBy: null;
  registrationPolicyAcceptedAt: Timestamp | null;
  createdAt: FieldValue;
  updatedAt: FieldValue;
}

/**
 * Exact Firestore update shape permitted by firestore.rules on /users/{uid} update.
 */
export interface UpdateDisplayNamePayload {
  displayName: string;
  updatedAt: FieldValue;
}

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

export function isUserStatus(value: unknown): value is UserStatus {
  return typeof value === 'string' && (USER_STATUSES as readonly string[]).includes(value);
}

export function getHomeRouteForRole(role: UserRole): string {
  switch (role) {
    case 'student':
      return '/student';
    case 'instructor':
      return '/instructor';
    case 'admin':
      return '/admin';
  }
}

export function getStatusRouteForProfile(profile: Pick<UserProfile, 'role' | 'status'>): string {
  switch (profile.status) {
    case 'approved':
      return getHomeRouteForRole(profile.role);
    case 'pending':
      return '/pending-approval';
    case 'rejected':
      return '/account-rejected';
    case 'suspended':
      return '/account-suspended';
  }
}
