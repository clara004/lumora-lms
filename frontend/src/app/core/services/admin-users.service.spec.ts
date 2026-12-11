import { TestBed } from '@angular/core/testing';
import { Firestore, Timestamp } from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import { Functions } from '@angular/fire/functions';

const firestoreMocks = vi.hoisted(() => ({
  doc: vi.fn((...parts: unknown[]) => ({ path: parts.slice(1).join('/') })),
  serverTimestamp: vi.fn(() => 'server-time'),
  updateDoc: vi.fn().mockResolvedValue(undefined),
  runTransaction: vi.fn(),
  transactionUpdate: vi.fn(),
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
    runTransaction: firestoreMocks.runTransaction,
    collection: vi.fn(), getDocs: vi.fn(), orderBy: vi.fn(), query: vi.fn(), where: vi.fn(),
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
});
