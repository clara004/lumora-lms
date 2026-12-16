import { TestBed } from '@angular/core/testing';
import { Firestore, Timestamp } from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import { Functions } from '@angular/fire/functions';

const firestoreMocks = vi.hoisted(() => ({
  doc: vi.fn((...parts: unknown[]) => ({ path: parts.slice(1).join('/') })),
  serverTimestamp: vi.fn(() => 'server-time'),
  updateDoc: vi.fn().mockResolvedValue(undefined),
  deleteDoc: vi.fn().mockResolvedValue(undefined),
  getDoc: vi.fn(),
  getDocs: vi.fn().mockResolvedValue({ docs: [] }),
  runTransaction: vi.fn(),
  transactionUpdate: vi.fn(),
  transactionSet: vi.fn(),
}));
vi.mock('@angular/fire/firestore', () => {
  class TestTimestamp {
    static now(): TestTimestamp { return new TestTimestamp(); }
  }
  return {
    Firestore: class TestFirestore {},
    Timestamp: TestTimestamp,
    doc: firestoreMocks.doc,
    serverTimestamp: firestoreMocks.serverTimestamp,
    updateDoc: firestoreMocks.updateDoc,
    deleteDoc: firestoreMocks.deleteDoc,
    getDoc: firestoreMocks.getDoc,
    getDocs: firestoreMocks.getDocs,
    runTransaction: firestoreMocks.runTransaction,
    collection: vi.fn(), orderBy: vi.fn(), query: vi.fn(), where: vi.fn(),
  };
});

import {
  ADMIN_USERS_GATEWAY,
  AdminUsersGateway,
  AdminUsersService,
} from './admin-users.service';

describe('AdminUsersService', () => {
  let service: AdminUsersService;
  let gateway: AdminUsersGateway;

  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.doc.mockImplementation((...parts: unknown[]) => ({ path: parts.slice(1).join('/') }));
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    firestoreMocks.runTransaction.mockImplementation(async (_db: unknown, callback: (tx: any) => unknown) => callback({
      get: vi.fn(async (ref: {path:string}) => ref.path === 'users/student-1'
        ? { exists: () => true, data: () => ({ role:'student', status:'pending', studentNumber:null, institutionalId:'ABC' }) }
        : { exists: () => false, data: () => ({}) }),
      set: vi.fn(), update: firestoreMocks.transactionUpdate,
    }));
    gateway = {
      listUserDocs: vi.fn().mockResolvedValue([
        {
          id: 'student-1',
          data: {
            uid: 'student-1',
            email: 'student-1@example.com',
            displayName: 'Jane Doe',
            role: 'student',
            status: 'pending',
            studentNumber: null,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          },
        },
      ]),
      callFunction: vi.fn().mockResolvedValue({
        ok: true,
        uid: 'student-1',
        role: 'student',
        status: 'approved',
        studentNumber: 'LM-2026-00001',
        auditLogId: 'log-1',
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminUsersService,
        { provide: Firestore, useValue: {} },
        { provide: Auth, useValue: { currentUser: { uid: 'admin-1' } } },
        { provide: Functions, useValue: {} },
        { provide: ADMIN_USERS_GATEWAY, useValue: gateway },
      ],
    });

    service = TestBed.inject(AdminUsersService);
  });

  it('lists and parses user profiles using the provided filters', async () => {
    const users = await service.listUsers({ role: 'student', status: 'pending' });

    expect(gateway.listUserDocs).toHaveBeenCalledWith({
      role: 'student',
      status: 'pending',
    });
    expect(users.length).toBe(1);
    expect(users[0].uid).toBe('student-1');
    expect(users[0].status).toBe('pending');
    expect(users[0].studentNumber).toBeNull();
  });

  it('approves and rejects students with direct Firestore writes', async () => {
    await service.approveStudent('student-1');
    expect(firestoreMocks.runTransaction).toHaveBeenCalledOnce();
    expect(firestoreMocks.transactionUpdate).toHaveBeenCalledWith(
      { path: 'users/student-1' },
      expect.objectContaining({ status: 'approved', reviewedBy: 'admin-1', institutionalIdVerified: false })
    );

    await service.approveStudent('student-1', true);
    expect(firestoreMocks.runTransaction).toHaveBeenCalledTimes(2);

    await service.rejectStudent('student-1', '  Missing ID  ');
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { path: 'users/student-1' },
      expect.objectContaining({ status: 'rejected', reviewedBy: 'admin-1', rejectionReason: 'Missing ID' })
    );

    await service.suspendUser('student-1', '  Policy breach  ');
    expect(gateway.callFunction).toHaveBeenCalledWith('suspendUser', {
      targetUid: 'student-1',
      reason: 'Policy breach',
    });

    await service.restoreUser('student-1');
    expect(gateway.callFunction).toHaveBeenCalledWith('restoreUser', {
      targetUid: 'student-1',
    });

    await service.promoteToInstructor('student-1', 'TA assignment');
    expect(gateway.callFunction).toHaveBeenCalledWith('promoteToInstructor', {
      targetUid: 'student-1',
      reason: 'TA assignment',
    });
  });

  it('assigns an approved student through the stable course/student enrollment path', async () => {
    const transactionSet = vi.fn();
    firestoreMocks.runTransaction.mockImplementationOnce(async (_db: unknown, callback: (tx: any) => unknown) => callback({
      get: vi.fn(async (ref: { path: string }) => {
        if (ref.path === 'users/student-1') {
          return { exists: () => true, data: () => ({ uid: 'student-1', displayName: 'Jane Student', role: 'student', status: 'approved' }) };
        }
        if (ref.path === 'courses/course-1') {
          return { exists: () => true, data: () => ({ status: 'published' }) };
        }
        return { exists: () => false, data: () => ({}) };
      }),
      set: transactionSet,
      update: vi.fn(),
    }));

    await service.assignStudentToCourse('student-1', 'course-1');

    expect(transactionSet).toHaveBeenCalledWith(
      { path: 'courses/course-1/enrollments/student-1' },
      expect.objectContaining({
        studentId: 'student-1',
        courseId: 'course-1',
        status: 'active',
        assignedBy: 'admin-1',
        studentName: 'Jane Student',
        studentNumber: '',
        createdAt: 'server-time',
        updatedAt: 'server-time',
      }),
    );
  });

  it('prevents assigning a student who already has an active enrollment', async () => {
    const transactionSet = vi.fn();
    firestoreMocks.runTransaction.mockImplementationOnce(async (_db: unknown, callback: (tx: any) => unknown) => callback({
      get: vi.fn(async (ref: { path: string }) => {
        if (ref.path === 'users/student-1') {
          return { exists: () => true, data: () => ({ uid: 'student-1', role: 'student', status: 'approved' }) };
        }
        if (ref.path === 'courses/course-1') {
          return { exists: () => true, data: () => ({ status: 'published' }) };
        }
        return { exists: () => true, data: () => ({ status: 'active' }) };
      }),
      set: transactionSet,
      update: vi.fn(),
    }));

    await expect(service.assignStudentToCourse('student-1', 'course-1'))
      .rejects.toThrow('already assigned');
    expect(transactionSet).not.toHaveBeenCalled();
  });

  it('reactivates an existing inactive enrollment in place', async () => {
    const transactionUpdate = vi.fn();
    const createdAt = new Timestamp(1, 0);
    firestoreMocks.runTransaction.mockImplementationOnce(async (_db: unknown, callback: (tx: any) => unknown) => callback({
      get: vi.fn(async (ref: { path: string }) => {
        if (ref.path === 'users/student-1') {
          return { exists: () => true, data: () => ({ uid: 'student-1', role: 'student', status: 'approved' }) };
        }
        if (ref.path === 'courses/course-1') {
          return { exists: () => true, data: () => ({ status: 'published' }) };
        }
        return { exists: () => true, data: () => ({ status: 'dropped', createdAt }) };
      }),
      set: vi.fn(),
      update: transactionUpdate,
    }));

    await service.assignStudentToCourse('student-1', 'course-1');

    expect(transactionUpdate).toHaveBeenCalledWith(
      { path: 'courses/course-1/enrollments/student-1' },
      expect.objectContaining({ status: 'active', assignedBy: 'admin-1', updatedAt: 'server-time' }),
    );
    expect(transactionUpdate.mock.calls[0][1]).not.toHaveProperty('createdAt');
  });

  it('rejects malformed student or course document IDs before starting a transaction', async () => {
    await expect(service.assignStudentToCourse('student/other', 'course-1'))
      .rejects.toThrow('Student ID is invalid');
    await expect(service.assignStudentToCourse('student-1', 'course/other'))
      .rejects.toThrow('Course ID is invalid');
    expect(firestoreMocks.runTransaction).not.toHaveBeenCalled();
  });

  it('maps callable error codes to friendly messages', () => {
    expect(service.mapError({ code: 'functions/unauthenticated' })).toContain(
      'session has expired'
    );
    expect(
      service.mapError({
        code: 'functions/failed-precondition',
        message: 'Only pending students can be approved.',
      })
    ).toBe('Only pending students can be approved.');
  });

  it('enforces course seat capacity when assigning a student', async () => {
    firestoreMocks.getDocs.mockResolvedValueOnce({ docs: [{ id: 's1' }, { id: 's2' }] });
    firestoreMocks.runTransaction.mockImplementationOnce(async (_db: unknown, callback: (tx: any) => unknown) => callback({
      get: vi.fn(async (ref: { path: string }) => {
        if (ref.path === 'users/student-1') {
          return { exists: () => true, data: () => ({ uid: 'student-1', role: 'student', status: 'approved' }) };
        }
        if (ref.path === 'courses/course-1') {
          return { exists: () => true, data: () => ({ status: 'published', capacity: 2 }) };
        }
        return { exists: () => false, data: () => ({}) };
      }),
      set: vi.fn(),
      update: vi.fn(),
    }));

    await expect(service.assignStudentToCourse('student-1', 'course-1'))
      .rejects.toThrow('seat capacity');
  });

  it('approves and rejects enrollment requests and deletes non-admin user profiles', async () => {
    firestoreMocks.runTransaction.mockImplementationOnce(async (_db: unknown, callback: (tx: any) => unknown) => callback({
      get: vi.fn(async (ref: { path: string }) => {
        if (ref.path === 'users/student-1') {
          return { exists: () => true, data: () => ({ uid: 'student-1', displayName: 'Jane', role: 'student', status: 'approved' }) };
        }
        if (ref.path === 'courses/course-1') {
          return { exists: () => true, data: () => ({ status: 'published', capacity: 30 }) };
        }
        return { exists: () => false, data: () => ({}) };
      }),
      set: vi.fn(),
      update: vi.fn(),
    }));

    await service.approveEnrollmentRequest('course-1', 'student-1');
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { path: 'courses/course-1/enrollmentRequests/student-1' },
      expect.objectContaining({ status: 'approved', reviewedBy: 'admin-1' }),
    );

    await service.rejectEnrollmentRequest('course-1', 'student-1', 'Prerequisite missing');
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { path: 'courses/course-1/enrollmentRequests/student-1' },
      expect.objectContaining({ status: 'rejected', rejectionReason: 'Prerequisite missing' }),
    );

    firestoreMocks.getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ role: 'student' }) });
    await service.deleteUser('student-1');
    expect(firestoreMocks.deleteDoc).toHaveBeenCalledWith({ path: 'users/student-1' });
  });

  it('deactivates active enrollments when removing a student from a course', async () => {
    firestoreMocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ studentId: 'student-1', courseId: 'course-1', status: 'active' }),
    });

    await service.removeStudentFromCourse('course-1', 'student-1');

    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { path: 'courses/course-1/enrollments/student-1' },
      { status: 'inactive', updatedAt: 'server-time' },
    );
  });
});
