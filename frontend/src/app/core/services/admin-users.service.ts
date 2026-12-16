import { Injectable, InjectionToken, inject } from '@angular/core';
import {
  Firestore,
  QueryConstraint,
  Timestamp,
  collection,
  doc,
  getDoc,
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

export interface AssignableCourse {
  id: string;
  title: string;
  code: string;
}

export interface CourseEnrollment {
  studentId: string;
  courseId: string;
  status: string;
  studentName: string;
  studentEmail: string;
  assignedBy: string | null;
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

  async listApprovedStudents(): Promise<UserProfile[]> {
    const rawDocs = await this.queryUsersFromFirestore({ role: 'student', status: 'approved' });
    return rawDocs
      .map((entry) => this.parseProfile(entry.id, entry.data))
      .filter((profile): profile is UserProfile => profile?.role === 'student' && profile.status === 'approved');
  }

  async listAssignableCourses(): Promise<AssignableCourse[]> {
    const snapshot = await getDocs(query(
      collection(this.firestore, 'courses'),
      where('status', '==', 'published'),
    ));
    return snapshot.docs.map((course) => ({
      id: course.id,
      title: typeof course.data()['title'] === 'string' ? course.data()['title'] as string : course.id,
      code: typeof course.data()['code'] === 'string' ? course.data()['code'] as string : course.id,
    })).sort((left, right) => left.title.localeCompare(right.title));
  }

  async listCourseEnrollments(courseId: string): Promise<CourseEnrollment[]> {
    this.validateDocumentId(courseId, 'Course');
    const snapshot = await getDocs(collection(this.firestore, 'courses', courseId, 'enrollments'));
    return Promise.all(snapshot.docs.map(async (enrollment) => {
      const data = enrollment.data();
      const studentId = typeof data['studentId'] === 'string' ? data['studentId'] : enrollment.id;
      const student = await getDoc(doc(this.firestore, 'users', studentId));
      const profile = student.exists() ? student.data() : {};
      return {
        studentId,
        courseId,
        status: typeof data['status'] === 'string' ? data['status'] : 'unknown',
        studentName: typeof profile['displayName'] === 'string' ? profile['displayName'] : studentId,
        studentEmail: typeof profile['email'] === 'string' ? profile['email'] : '',
        assignedBy: typeof data['assignedBy'] === 'string' ? data['assignedBy'] : null,
      };
    }));
  }

  async assignStudentToCourse(studentId: string, courseId: string): Promise<void> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    this.validateDocumentId(studentId, 'Student');
    this.validateDocumentId(courseId, 'Course');

    const studentRef = doc(this.firestore, 'users', studentId);
    const courseRef = doc(this.firestore, 'courses', courseId);
    const enrollmentRef = doc(this.firestore, 'courses', courseId, 'enrollments', studentId);

    await runTransaction(this.firestore, async (transaction) => {
      const [studentSnapshot, courseSnapshot, enrollmentSnapshot] = await Promise.all([
        transaction.get(studentRef),
        transaction.get(courseRef),
        transaction.get(enrollmentRef),
      ]);
      if (!studentSnapshot.exists() || studentSnapshot.data()['role'] !== 'student' || studentSnapshot.data()['status'] !== 'approved') {
        throw new Error('Only approved student accounts can be assigned to a course.');
      }
      if (!courseSnapshot.exists() || courseSnapshot.data()['status'] !== 'published') {
        throw new Error('Only published courses are available for assignment.');
      }
      if (enrollmentSnapshot.exists() && enrollmentSnapshot.data()['status'] === 'active') {
        throw new Error('This student is already assigned to the selected course.');
      }

      const now = serverTimestamp();
      const studentName = typeof studentSnapshot.data()['displayName'] === 'string'
        ? studentSnapshot.data()['displayName'].trim().slice(0, 100) : studentId;
      const studentNumber = typeof studentSnapshot.data()['studentNumber'] === 'string'
        ? studentSnapshot.data()['studentNumber'].slice(0, 40) : '';
      if (enrollmentSnapshot.exists()) {
        const existing = enrollmentSnapshot.data();
        const existingCreatedAt = existing['createdAt'];
        transaction.update(enrollmentRef, {
          status: 'active',
          assignedBy: adminUid,
          studentName,
          studentNumber,
          ...(!(existingCreatedAt instanceof Timestamp) ? { createdAt: now } : {}),
          updatedAt: now,
        });
      } else {
        transaction.set(enrollmentRef, {
          studentId,
          courseId,
          status: 'active',
          assignedBy: adminUid,
          studentName,
          studentNumber,
          createdAt: now,
          updatedAt: now,
        });
      }
    });
  }

  private validateDocumentId(value: string, label: string): void {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
      throw new Error(`${label} ID is invalid.`);
    }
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
      const user = userSnap.data();
      const role = user?.['role'];
      if (
        !userSnap.exists() ||
        (role !== 'student' && role !== 'instructor') ||
        user?.['status'] !== 'pending'
      ) {
        throw new Error('Only pending student or instructor registrations can be approved.');
      }
      const idVerified = Boolean(user['institutionalId'] && institutionalIdReviewed);
      let studentNumber: string | null = null;
      if (role === 'student') {
        const counterSnap = await transaction.get(counterRef);
        const counter = counterSnap.exists() ? counterSnap.data() : {};
        const year = new Date().getUTCFullYear();
        const sequence = (counter['year'] === year && Number.isInteger(counter['lastSequence']) ? counter['lastSequence'] : 0) + 1;
        studentNumber = typeof user['studentNumber'] === 'string'
          ? user['studentNumber']
          : `LM-${year}-${String(sequence).padStart(5, '0')}`;
        if (!user['studentNumber']) {
          transaction.set(counterRef, { year, lastSequence: sequence, updatedAt: serverTimestamp() });
        }
      }
      transaction.update(userRef, {
        status: 'approved', studentNumber,
        institutionalIdVerified: idVerified,
        institutionalIdVerifiedAt: idVerified ? serverTimestamp() : null,
        institutionalIdVerifiedBy: idVerified ? adminUid : null,
        reviewedAt: serverTimestamp(), reviewedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, uid: targetUid, role, status: 'approved', studentNumber, auditLogId: '' };
    });
  }

  async rejectStudent(
    targetUid: string,
    reason?: string,
    targetRole: UserRole = 'student'
  ): Promise<AdminUserMutationResult> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) return Promise.reject(new Error('Your session has expired. Please sign in again.'));
    const userRef = doc(this.firestore, 'users', targetUid);
    await updateDoc(userRef, {
      status: 'rejected', reviewedAt: serverTimestamp(), reviewedBy: adminUid,
      updatedAt: serverTimestamp(), ...(reason?.trim() ? { rejectionReason: reason.trim() } : {}),
    });
    return {
      ok: true,
      uid: targetUid,
      role: targetRole === 'instructor' ? 'instructor' : 'student',
      status: 'rejected',
      studentNumber: null,
      auditLogId: '',
    };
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
