import { Injectable, InjectionToken, inject } from '@angular/core';
import {
  Firestore,
  QueryConstraint,
  Timestamp,
  collection,
  deleteDoc,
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
  capacity: number | null;
}

export interface CourseEnrollmentRequest {
  studentId: string;
  courseId: string;
  courseTitle: string;
  courseCode: string;
  studentName: string;
  studentEmail: string;
  status: string;
  createdAt: Timestamp | null;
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
    return snapshot.docs.map((course) => {
      const data = course.data();
      return {
        id: course.id,
        title: typeof data['title'] === 'string' ? data['title'] as string : course.id,
        code: typeof data['code'] === 'string' ? data['code'] as string : course.id,
        capacity: typeof data['capacity'] === 'number' && Number.isFinite(data['capacity']) ? data['capacity'] as number : null,
      };
    }).sort((left, right) => left.title.localeCompare(right.title));
  }

  async listPendingEnrollmentRequests(courses?: AssignableCourse[]): Promise<CourseEnrollmentRequest[]> {
    const publishedCourses = courses ?? await this.listAssignableCourses();
    const batches = await Promise.all(
      publishedCourses.map(async (course) => {
        const snap = await getDocs(query(
          collection(this.firestore, 'courses', course.id, 'enrollmentRequests'),
          where('status', '==', 'pending'),
        ));
        return Promise.all(
          snap.docs.map(async (requestDoc) => {
            const data = requestDoc.data();
            const studentId = typeof data['studentId'] === 'string' ? data['studentId'] : requestDoc.id;
            const studentSnap = await getDoc(doc(this.firestore, 'users', studentId));
            const studentData = studentSnap.exists() ? studentSnap.data() : {};
            return {
              studentId,
              courseId: course.id,
              courseTitle: course.title,
              courseCode: course.code,
              studentName: typeof studentData['displayName'] === 'string' ? studentData['displayName'] : studentId,
              studentEmail: typeof studentData['email'] === 'string' ? studentData['email'] : '',
              status: typeof data['status'] === 'string' ? data['status'] : 'pending',
              createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null,
            } satisfies CourseEnrollmentRequest;
          })
        );
      })
    );
    return batches.flat();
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
    const activeEnrollmentsSnap = await getDocs(query(
      collection(this.firestore, 'courses', courseId, 'enrollments'),
      where('status', '==', 'active'),
    ));
    const activeCount = activeEnrollmentsSnap?.docs?.length ?? 0;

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
      const capacity = courseSnapshot.data()['capacity'];
      if (typeof capacity === 'number' && Number.isFinite(capacity) && capacity > 0 && activeCount >= capacity) {
        throw new Error('This course has reached its seat capacity.');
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

  async approveEnrollmentRequest(courseId: string, studentId: string): Promise<void> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    await this.assignStudentToCourse(studentId, courseId);
    const requestRef = doc(this.firestore, 'courses', courseId, 'enrollmentRequests', studentId);
    await updateDoc(requestRef, {
      status: 'approved',
      reviewedBy: adminUid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  async rejectEnrollmentRequest(courseId: string, studentId: string, reason?: string): Promise<void> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    this.validateDocumentId(courseId, 'Course');
    this.validateDocumentId(studentId, 'Student');
    const requestRef = doc(this.firestore, 'courses', courseId, 'enrollmentRequests', studentId);
    await updateDoc(requestRef, {
      status: 'rejected',
      reviewedBy: adminUid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...(reason?.trim() ? { rejectionReason: reason.trim().slice(0, 500) } : {}),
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

  async suspendUser(
    targetUid: string,
    reason: string
  ): Promise<AdminUserMutationResult> {
    if (this.customGateway) {
      return this.invokeCallable<{ targetUid: string; reason: string }, AdminUserMutationResult>('suspendUser', {
        targetUid,
        reason: reason.trim(),
      });
    }
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    if (adminUid === targetUid) throw new Error('You cannot suspend your own account.');
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3 || trimmedReason.length > 500) {
      throw new Error('Suspension reason must be between 3 and 500 characters.');
    }
    const userRef = doc(this.firestore, 'users', targetUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) throw new Error('User profile not found.');
    const role = isUserRole(snap.data()['role']) ? snap.data()['role'] as UserRole : 'student';
    if (role === 'admin' || snap.data()['status'] !== 'approved') {
      throw new Error('Only approved non-admin accounts can be suspended.');
    }
    await updateDoc(userRef, {
      status: 'suspended',
      suspensionReason: trimmedReason,
      suspendedAt: serverTimestamp(),
      suspendedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
    return {
      ok: true,
      uid: targetUid,
      role,
      status: 'suspended',
      studentNumber: typeof snap.data()['studentNumber'] === 'string' ? snap.data()['studentNumber'] : null,
      auditLogId: '',
    };
  }

  async restoreUser(
    targetUid: string,
    reason?: string
  ): Promise<AdminUserMutationResult> {
    if (this.customGateway) {
      return this.invokeCallable<{ targetUid: string; reason?: string }, AdminUserMutationResult>('restoreUser', {
        targetUid,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      });
    }
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    const userRef = doc(this.firestore, 'users', targetUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) throw new Error('User profile not found.');
    const role = isUserRole(snap.data()['role']) ? snap.data()['role'] as UserRole : 'student';
    if (role === 'admin' || snap.data()['status'] !== 'suspended') {
      throw new Error('Only suspended non-admin accounts can be restored.');
    }
    const trimmedReason = reason?.trim();
    await updateDoc(userRef, {
      status: 'approved',
      restoredAt: serverTimestamp(),
      restoredBy: adminUid,
      updatedAt: serverTimestamp(),
      ...(trimmedReason ? { restorationReason: trimmedReason.slice(0, 500) } : {}),
    });
    return {
      ok: true,
      uid: targetUid,
      role,
      status: 'approved',
      studentNumber: typeof snap.data()['studentNumber'] === 'string' ? snap.data()['studentNumber'] : null,
      auditLogId: '',
    };
  }

  async promoteToInstructor(
    targetUid: string,
    reason?: string
  ): Promise<AdminUserMutationResult> {
    if (this.customGateway) {
      return this.invokeCallable<{ targetUid: string; reason?: string }, AdminUserMutationResult>('promoteToInstructor', {
        targetUid,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      });
    }
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    const userRef = doc(this.firestore, 'users', targetUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) throw new Error('User profile not found.');
    if (snap.data()['role'] !== 'student' || snap.data()['status'] !== 'approved') {
      throw new Error('Only approved student accounts can be promoted to Instructor.');
    }
    const trimmedReason = reason?.trim();
    await updateDoc(userRef, {
      role: 'instructor',
      promotedAt: serverTimestamp(),
      promotedBy: adminUid,
      updatedAt: serverTimestamp(),
      ...(trimmedReason ? { promotionReason: trimmedReason.slice(0, 500) } : {}),
    });
    await this.cleanupStudentCourseRecords(targetUid, adminUid, 'Account promoted to Instructor.');
    return {
      ok: true,
      uid: targetUid,
      role: 'instructor',
      status: 'approved',
      studentNumber: typeof snap.data()['studentNumber'] === 'string' ? snap.data()['studentNumber'] : null,
      auditLogId: '',
    };
  }

  async removeStudentFromCourse(courseId: string, studentId: string): Promise<void> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    this.validateDocumentId(courseId, 'Course');
    this.validateDocumentId(studentId, 'Student');
    const enrollmentRef = doc(this.firestore, 'courses', courseId, 'enrollments', studentId);
    const snap = await getDoc(enrollmentRef);
    if (!snap.exists() || snap.data()['status'] !== 'active') {
      throw new Error('Only active enrollments can be removed.');
    }
    await updateDoc(enrollmentRef, {
      status: 'inactive',
      updatedAt: serverTimestamp(),
    });
  }

  async deleteUser(targetUid: string): Promise<void> {
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) throw new Error('Your session has expired. Please sign in again.');
    if (adminUid === targetUid) throw new Error('You cannot delete your own administrator account.');
    this.validateDocumentId(targetUid, 'User');
    const userRef = doc(this.firestore, 'users', targetUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) throw new Error('User profile not found.');
    if (snap.data()['role'] === 'admin') {
      throw new Error('Administrator accounts cannot be deleted here.');
    }
    await this.cleanupStudentCourseRecords(targetUid, adminUid, 'User profile deleted.');
    await deleteDoc(userRef);
  }

  private async cleanupStudentCourseRecords(
    targetUid: string,
    adminUid: string,
    requestRejectionReason: string
  ): Promise<void> {
    const coursesSnap = await getDocs(collection(this.firestore, 'courses'));
    const courses = coursesSnap?.docs ?? [];
    await Promise.all(
      courses.map(async (courseDoc) => {
        const enrollmentRef = doc(this.firestore, 'courses', courseDoc.id, 'enrollments', targetUid);
        const enrollmentSnap = await getDoc(enrollmentRef);
        if (enrollmentSnap?.exists() && enrollmentSnap.data()['status'] === 'active') {
          await updateDoc(enrollmentRef, {
            status: 'inactive',
            updatedAt: serverTimestamp(),
          });
        }

        const requestRef = doc(this.firestore, 'courses', courseDoc.id, 'enrollmentRequests', targetUid);
        const requestSnap = await getDoc(requestRef);
        if (requestSnap?.exists() && requestSnap.data()['status'] === 'pending') {
          await updateDoc(requestRef, {
            status: 'rejected',
            reviewedBy: adminUid,
            reviewedAt: serverTimestamp(),
            rejectionReason: requestRejectionReason,
            updatedAt: serverTimestamp(),
          });
        }
      })
    );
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
