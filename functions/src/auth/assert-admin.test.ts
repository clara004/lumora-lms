import assert from 'node:assert/strict';
import test from 'node:test';
import { Auth, UserRecord } from 'firebase-admin/auth';
import { CallableRequest, HttpsError } from 'firebase-functions/v2/https';

import { InMemoryFirestore } from '../testing/in-memory-firestore';
import { assertApprovedAdmin } from './assert-admin';

function makeAuthMock(overrides: Partial<UserRecord> | null): Pick<Auth, 'getUser'> {
  return {
    getUser: async (uid: string) => {
      if (!overrides) {
        throw new Error('auth/user-not-found');
      }
      return {
        uid,
        email: `${uid}@example.com`,
        emailVerified: true,
        disabled: false,
        displayName: 'Admin User',
        ...overrides,
      } as UserRecord;
    },
  };
}

function makeRequest(
  uid: string | null,
  emailVerified = true
): Pick<CallableRequest<unknown>, 'auth'> {
  if (!uid) {
    return { auth: undefined };
  }
  return {
    auth: {
      uid,
      token: {
        email_verified: emailVerified,
      },
    } as unknown as CallableRequest<unknown>['auth'],
  };
}

test('assertApprovedAdmin rejects unauthenticated callers', async () => {
  const db = new InMemoryFirestore();
  await assert.rejects(
    () =>
      assertApprovedAdmin(makeRequest(null), {
        auth: makeAuthMock({}),
        firestore: db,
      }),
    (err: unknown) => err instanceof HttpsError && err.code === 'unauthenticated'
  );
});

test('assertApprovedAdmin rejects callers without verified email token', async () => {
  const db = new InMemoryFirestore();
  await assert.rejects(
    () =>
      assertApprovedAdmin(makeRequest('admin-1', false), {
        auth: makeAuthMock({ emailVerified: false }),
        firestore: db,
      }),
    (err: unknown) => err instanceof HttpsError && err.code === 'permission-denied'
  );
});

test('assertApprovedAdmin rejects disabled Firebase Auth accounts', async () => {
  const db = new InMemoryFirestore();
  db.seed('users/admin-1', {
    uid: 'admin-1',
    email: 'admin-1@example.com',
    role: 'admin',
    status: 'approved',
  });

  await assert.rejects(
    () =>
      assertApprovedAdmin(makeRequest('admin-1', true), {
        auth: makeAuthMock({ disabled: true }),
        firestore: db,
      }),
    (err: unknown) => err instanceof HttpsError && err.code === 'permission-denied'
  );
});

test('assertApprovedAdmin rejects missing Firestore profiles', async () => {
  const db = new InMemoryFirestore();
  await assert.rejects(
    () =>
      assertApprovedAdmin(makeRequest('admin-1', true), {
        auth: makeAuthMock({}),
        firestore: db,
      }),
    (err: unknown) => err instanceof HttpsError && err.code === 'permission-denied'
  );
});

test('assertApprovedAdmin rejects non-admin callers', async () => {
  const db = new InMemoryFirestore();
  db.seed('users/student-1', {
    uid: 'student-1',
    email: 'student-1@example.com',
    role: 'student',
    status: 'approved',
  });

  await assert.rejects(
    () =>
      assertApprovedAdmin(makeRequest('student-1', true), {
        auth: makeAuthMock({}),
        firestore: db,
      }),
    (err: unknown) => err instanceof HttpsError && err.code === 'permission-denied'
  );
});

test('assertApprovedAdmin rejects pending or suspended admins', async () => {
  const db = new InMemoryFirestore();
  db.seed('users/pending-admin', {
    uid: 'pending-admin',
    email: 'pending-admin@example.com',
    role: 'admin',
    status: 'pending',
  });
  db.seed('users/suspended-admin', {
    uid: 'suspended-admin',
    email: 'suspended-admin@example.com',
    role: 'admin',
    status: 'suspended',
  });

  for (const uid of ['pending-admin', 'suspended-admin']) {
    await assert.rejects(
      () =>
        assertApprovedAdmin(makeRequest(uid, true), {
          auth: makeAuthMock({}),
          firestore: db,
        }),
      (err: unknown) => err instanceof HttpsError && err.code === 'permission-denied'
    );
  }
});

test('assertApprovedAdmin succeeds for verified, enabled, approved admin', async () => {
  const db = new InMemoryFirestore();
  db.seed('users/admin-1', {
    uid: 'admin-1',
    email: 'admin-1@example.com',
    displayName: 'Primary Admin',
    role: 'admin',
    status: 'approved',
  });

  const ctx = await assertApprovedAdmin(makeRequest('admin-1', true), {
    auth: makeAuthMock({}),
    firestore: db,
  });

  assert.deepEqual(ctx, {
    uid: 'admin-1',
    email: 'admin-1@example.com',
    displayName: 'Primary Admin',
  });
});
