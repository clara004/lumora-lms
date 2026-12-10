import assert from 'node:assert/strict';
import test from 'node:test';
import { Auth } from 'firebase-admin/auth';
import { HttpsError } from 'firebase-functions/v2/https';

import { AuthenticatedAdminContext } from '../auth/assert-admin';
import { InMemoryFirestore } from '../testing/in-memory-firestore';
import { STUDENT_NUMBERS_COUNTER_PATH } from './student-number';
import {
  ADMIN_AUDIT_LOGS_COLLECTION,
  UserAdminService,
} from './user-admin.service';

const ADMIN_ACTOR: AuthenticatedAdminContext = {
  uid: 'admin-1',
  email: 'admin-1@example.com',
  displayName: 'Primary Admin',
};

function setupTestService(year = 2026): {
  db: InMemoryFirestore;
  service: UserAdminService;
  revokedUids: string[];
  setYear: (nextYear: number) => void;
} {
  const db = new InMemoryFirestore();
  const revokedUids: string[] = [];
  let activeYear = year;

  const authMock: Pick<Auth, 'revokeRefreshTokens'> = {
    revokeRefreshTokens: async (uid: string) => {
      revokedUids.push(uid);
    },
  };

  const service = new UserAdminService({
    firestore: db,
    auth: authMock,
    now: () => new Date(Date.UTC(activeYear, 5, 15)),
  });

  return {
    db,
    service,
    revokedUids,
    setYear: (nextYear: number) => {
      activeYear = nextYear;
    },
  };
}

test('approveStudent initializes counter, assigns LM-YYYY-00001, updates status, and logs audit entry', async () => {
  const { db, service } = setupTestService(2026);
  db.seed('users/student-1', {
    uid: 'student-1',
    email: 'student-1@example.com',
    displayName: 'Student One',
    role: 'student',
    status: 'pending',
    studentNumber: null,
    institutionalId: 'STU-2026-1001',
    institutionalIdVerified: false,
  });

  const result = await service.approveStudent(ADMIN_ACTOR, 'student-1', true);

  assert.equal(result.ok, true);
  assert.equal(result.status, 'approved');
  assert.equal(result.studentNumber, 'LM-2026-00001');

  const updated = db.read('users/student-1');
  assert.equal(updated?.['status'], 'approved');
  assert.equal(updated?.['studentNumber'], 'LM-2026-00001');
  assert.equal(updated?.['institutionalIdVerified'], true);
  assert.equal(updated?.['institutionalIdVerifiedBy'], ADMIN_ACTOR.uid);
  assert.ok(updated?.['institutionalIdVerifiedAt']);

  const counter = db.read(STUDENT_NUMBERS_COUNTER_PATH);
  assert.equal(counter?.['year'], 2026);
  assert.equal(counter?.['lastSequence'], 1);

  const logs = db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].data['logId'], result.auditLogId);
  assert.equal(logs[0].data['action'], 'APPROVE_STUDENT');
  assert.equal(logs[0].data['actorUid'], 'admin-1');
  assert.equal(logs[0].data['targetUid'], 'student-1');
  assert.equal(logs[0].data['previousStatus'], 'pending');
  assert.equal(logs[0].data['newStatus'], 'approved');
  assert.equal(logs[0].data['assignedStudentNumber'], 'LM-2026-00001');
});

test('approveStudent requires explicit institutional ID review confirmation when institutionalId is present', async () => {
  const { db, service } = setupTestService(2026);
  db.seed('users/student-with-id', {
    uid: 'student-with-id',
    email: 'student-with-id@example.com',
    displayName: 'Student With ID',
    role: 'student',
    status: 'pending',
    studentNumber: null,
    institutionalId: 'STU-2026-4455',
    institutionalIdVerified: false,
  });

  await assert.rejects(
    () => service.approveStudent(ADMIN_ACTOR, 'student-with-id'),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );

  await assert.rejects(
    () => service.approveStudent(ADMIN_ACTOR, 'student-with-id', false),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );

  await assert.rejects(
    () => service.approveStudent(ADMIN_ACTOR, 'student-with-id', 'yes'),
    (err: unknown) => err instanceof HttpsError && err.code === 'invalid-argument'
  );

  assert.equal(db.read('users/student-with-id')?.['status'], 'pending');
  assert.equal(db.read('users/student-with-id')?.['institutionalIdVerified'], false);
  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 0);
  assert.equal(db.read(STUDENT_NUMBERS_COUNTER_PATH), undefined);
});

test('concurrent approveStudent requests allocate unique sequential student numbers and reset on year change', async () => {
  const { db, service, setYear } = setupTestService(2026);
  for (const idx of [1, 2, 3]) {
    db.seed(`users/student-${idx}`, {
      uid: `student-${idx}`,
      email: `student-${idx}@example.com`,
      displayName: `Student ${idx}`,
      role: 'student',
      status: 'pending',
      studentNumber: null,
    });
  }

  const results = await Promise.all([
    service.approveStudent(ADMIN_ACTOR, 'student-1'),
    service.approveStudent(ADMIN_ACTOR, 'student-2'),
    service.approveStudent(ADMIN_ACTOR, 'student-3'),
  ]);

  const numbers = results.map((r) => r.studentNumber);
  assert.deepEqual(numbers, [
    'LM-2026-00001',
    'LM-2026-00002',
    'LM-2026-00003',
  ]);
  assert.equal(new Set(numbers).size, 3);
  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 3);

  setYear(2027);
  db.seed('users/student-4', {
    uid: 'student-4',
    email: 'student-4@example.com',
    displayName: 'Student 4',
    role: 'student',
    status: 'pending',
    studentNumber: null,
  });

  const nextYearResult = await service.approveStudent(ADMIN_ACTOR, 'student-4');
  assert.equal(nextYearResult.studentNumber, 'LM-2027-00001');
});

test('approveStudent rejects already-approved students and non-students without writing audit logs', async () => {
  const { db, service } = setupTestService(2026);
  db.seed('users/approved-student', {
    uid: 'approved-student',
    email: 'approved@example.com',
    role: 'student',
    status: 'approved',
    studentNumber: 'LM-2026-00099',
  });
  db.seed('users/instructor-1', {
    uid: 'instructor-1',
    email: 'inst@example.com',
    role: 'instructor',
    status: 'pending',
    studentNumber: null,
  });

  await assert.rejects(
    () => service.approveStudent(ADMIN_ACTOR, 'approved-student'),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );

  await assert.rejects(
    () => service.approveStudent(ADMIN_ACTOR, 'instructor-1'),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );

  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 0);
  assert.equal(db.read(STUDENT_NUMBERS_COUNTER_PATH), undefined);
});

test('rejectStudent rejects pending students and blocks invalid targets without audit logs', async () => {
  const { db, service } = setupTestService(2026);
  db.seed('users/student-pending', {
    uid: 'student-pending',
    email: 'pending@example.com',
    role: 'student',
    status: 'pending',
    studentNumber: null,
  });

  const res = await service.rejectStudent(
    ADMIN_ACTOR,
    'student-pending',
    'Incomplete enrollment record'
  );
  assert.equal(res.status, 'rejected');
  assert.equal(db.read('users/student-pending')?.['status'], 'rejected');

  const logs = db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].data['action'], 'REJECT_STUDENT');
  assert.equal(logs[0].data['reason'], 'Incomplete enrollment record');

  await assert.rejects(
    () => service.rejectStudent(ADMIN_ACTOR, 'missing-user', 'Nope'),
    (err: unknown) => err instanceof HttpsError && err.code === 'not-found'
  );
  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 1);
});

test('suspendUser enforces self-suspension and admin-protection policies and revokes tokens', async () => {
  const { db, service, revokedUids } = setupTestService(2026);
  db.seed('users/admin-1', {
    uid: 'admin-1',
    email: 'admin-1@example.com',
    role: 'admin',
    status: 'approved',
  });
  db.seed('users/admin-2', {
    uid: 'admin-2',
    email: 'admin-2@example.com',
    role: 'admin',
    status: 'approved',
  });
  db.seed('users/student-1', {
    uid: 'student-1',
    email: 'student-1@example.com',
    role: 'student',
    status: 'approved',
    studentNumber: 'LM-2026-00001',
  });

  await assert.rejects(
    () => service.suspendUser(ADMIN_ACTOR, 'admin-1', 'Self lock test'),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );

  await assert.rejects(
    () => service.suspendUser(ADMIN_ACTOR, 'admin-2', 'Peer admin policy check'),
    (err: unknown) => err instanceof HttpsError && err.code === 'permission-denied'
  );

  await assert.rejects(
    () => service.suspendUser(ADMIN_ACTOR, 'student-1', '  '),
    (err: unknown) => err instanceof HttpsError && err.code === 'invalid-argument'
  );

  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 0);

  const suspended = await service.suspendUser(
    ADMIN_ACTOR,
    'student-1',
    'Policy violation'
  );
  assert.equal(suspended.status, 'suspended');
  assert.deepEqual(revokedUids, ['student-1']);
  assert.equal(db.read('users/student-1')?.['status'], 'suspended');
  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 1);
});

test('restoreUser restores suspended accounts preserving role & studentNumber, and blocks rejected accounts', async () => {
  const { db, service } = setupTestService(2026);
  db.seed('users/student-suspended', {
    uid: 'student-suspended',
    email: 'suspended@example.com',
    role: 'student',
    status: 'suspended',
    studentNumber: 'LM-2026-00007',
  });
  db.seed('users/student-rejected', {
    uid: 'student-rejected',
    email: 'rejected@example.com',
    role: 'student',
    status: 'rejected',
    studentNumber: null,
  });

  await assert.rejects(
    () => service.restoreUser(ADMIN_ACTOR, 'student-rejected', 'Attempted restore'),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );
  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 0);

  const restored = await service.restoreUser(
    ADMIN_ACTOR,
    'student-suspended',
    'Suspension cleared'
  );
  assert.equal(restored.status, 'approved');
  assert.equal(restored.role, 'student');
  assert.equal(restored.studentNumber, 'LM-2026-00007');
  assert.equal(db.read('users/student-suspended')?.['status'], 'approved');
  assert.equal(db.read('users/student-suspended')?.['studentNumber'], 'LM-2026-00007');

  const logs = db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].data['action'], 'RESTORE_USER');
});

test('promoteToInstructor promotes approved students preserving studentNumber and rejects invalid targets', async () => {
  const { db, service } = setupTestService(2026);
  db.seed('users/approved-student', {
    uid: 'approved-student',
    email: 'student@example.com',
    role: 'student',
    status: 'approved',
    studentNumber: 'LM-2026-00012',
  });
  db.seed('users/pending-student', {
    uid: 'pending-student',
    email: 'pending@example.com',
    role: 'student',
    status: 'pending',
    studentNumber: null,
  });
  db.seed('users/instructor-1', {
    uid: 'instructor-1',
    email: 'inst@example.com',
    role: 'instructor',
    status: 'approved',
    studentNumber: null,
  });

  await assert.rejects(
    () => service.promoteToInstructor(ADMIN_ACTOR, 'pending-student'),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );
  await assert.rejects(
    () => service.promoteToInstructor(ADMIN_ACTOR, 'instructor-1'),
    (err: unknown) => err instanceof HttpsError && err.code === 'failed-precondition'
  );
  assert.equal(db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION).length, 0);

  const promoted = await service.promoteToInstructor(
    ADMIN_ACTOR,
    'approved-student',
    'Appointed teaching assistant'
  );
  assert.equal(promoted.role, 'instructor');
  assert.equal(promoted.status, 'approved');
  assert.equal(promoted.studentNumber, 'LM-2026-00012');

  const stored = db.read('users/approved-student');
  assert.equal(stored?.['role'], 'instructor');
  assert.equal(stored?.['studentNumber'], 'LM-2026-00012');

  const logs = db.listPrefix(ADMIN_AUDIT_LOGS_COLLECTION);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].data['action'], 'PROMOTE_TO_INSTRUCTOR');
  assert.equal(logs[0].data['previousRole'], 'student');
  assert.equal(logs[0].data['newRole'], 'instructor');
});
