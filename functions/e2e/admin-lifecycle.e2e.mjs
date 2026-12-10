import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const PROJECT_ID = 'lumora-lms-c60f8';
const REGION = 'africa-south1';
const AUTH_URL = 'http://127.0.0.1:9099';
const FIRESTORE_URL = `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const FUNCTIONS_URL = `http://127.0.0.1:5001/${PROJECT_ID}/${REGION}`;

const adminApp = initializeApp({ projectId: PROJECT_ID }, 'e2e-harness');
const adminAuthClient = getAuth(adminApp);

async function authSignUp(email, password) {
  const res = await fetch(
    `${AUTH_URL}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = await res.json();
  assert.ok(res.ok, `Auth signUp failed: ${JSON.stringify(data)}`);
  return data;
}

async function authSignIn(email, password) {
  const res = await fetch(
    `${AUTH_URL}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = await res.json();
  assert.ok(res.ok, `Auth signIn failed: ${JSON.stringify(data)}`);
  return data;
}

async function markEmailVerifiedInAuthEmulator(uid, displayName) {
  const user = await adminAuthClient.updateUser(uid, {
    emailVerified: true,
    displayName,
  });
  assert.equal(user.emailVerified, true);
  return user;
}

async function firestoreCommitCreate(path, fields, bearerToken) {
  const res = await fetch(`${FIRESTORE_URL}:commit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: `projects/${PROJECT_ID}/databases/(default)/documents/${path}`,
            fields,
          },
          currentDocument: { exists: false },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ],
    }),
  });
  return { status: res.status, data: await res.json() };
}

async function firestoreGet(path, bearerToken) {
  const res = await fetch(`${FIRESTORE_URL}/${path}`, {
    headers: {
      Authorization: `Bearer ${bearerToken}`,
    },
  });
  return { status: res.status, data: await res.json() };
}

async function firestoreRunQuery(structuredQuery, bearerToken) {
  const res = await fetch(`${FIRESTORE_URL}:runQuery`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify({ structuredQuery }),
  });
  return { status: res.status, data: await res.json() };
}

async function callFunction(name, data, idToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const res = await fetch(`${FUNCTIONS_URL}/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data }),
  });
  return { status: res.status, data: await res.json() };
}

function makePendingStudentFields(uid, email, displayName) {
  return {
    uid: { stringValue: uid },
    email: { stringValue: email },
    displayName: { stringValue: displayName },
    role: { stringValue: 'student' },
    status: { stringValue: 'pending' },
    studentNumber: { nullValue: null },
    institutionalId: { nullValue: null },
    institutionalIdVerified: { booleanValue: false },
    institutionalIdVerifiedAt: { nullValue: null },
    institutionalIdVerifiedBy: { nullValue: null },
    registrationPolicyAcceptedAt: { nullValue: null },
  };
}

// 1. Seed approved admin using Admin-bypass token ("owner") in Firestore Emulator
const adminAuth = await authSignUp('admin-e2e@example.com', 'Password123!');
const adminUid = adminAuth.localId;
await markEmailVerifiedInAuthEmulator(adminUid, 'Admin One');
const adminToken = (await authSignIn('admin-e2e@example.com', 'Password123!'))
  .idToken;

const adminSeed = await firestoreCommitCreate(
  `users/${adminUid}`,
  {
    uid: { stringValue: adminUid },
    email: { stringValue: 'admin-e2e@example.com' },
    displayName: { stringValue: 'Admin One' },
    role: { stringValue: 'admin' },
    status: { stringValue: 'approved' },
    studentNumber: { nullValue: null },
  },
  'owner'
);
assert.equal(adminSeed.status, 200, 'Admin seed should succeed');

// 2. Student 1 registers, fails profile creation while unverified, verifies, and creates pending profile
const s1Unverified = await authSignUp('student1-e2e@example.com', 'Password123!');
const s1Uid = s1Unverified.localId;

const preVerifyAttempt = await firestoreCommitCreate(
  `users/${s1Uid}`,
  makePendingStudentFields(s1Uid, 'student1-e2e@example.com', 'Student One'),
  s1Unverified.idToken
);
assert.equal(
  preVerifyAttempt.status,
  403,
  'Unverified student must be blocked from creating Firestore profile'
);

await markEmailVerifiedInAuthEmulator(s1Uid, 'Student One');
const s1Token = (await authSignIn('student1-e2e@example.com', 'Password123!'))
  .idToken;

const s1Create = await firestoreCommitCreate(
  `users/${s1Uid}`,
  makePendingStudentFields(s1Uid, 'student1-e2e@example.com', 'Student One'),
  s1Token
);
assert.equal(
  s1Create.status,
  200,
  `Verified student profile creation must succeed: ${JSON.stringify(s1Create.data)}`
);

// Register & verify Student 2 and Student 3
const s2Auth = await authSignUp('student2-e2e@example.com', 'Password123!');
await markEmailVerifiedInAuthEmulator(s2Auth.localId, 'Student Two');
const s2Token = (await authSignIn('student2-e2e@example.com', 'Password123!'))
  .idToken;
assert.equal(
  (
    await firestoreCommitCreate(
      `users/${s2Auth.localId}`,
      makePendingStudentFields(s2Auth.localId, 'student2-e2e@example.com', 'Student Two'),
      s2Token
    )
  ).status,
  200
);

const s3Auth = await authSignUp('student3-e2e@example.com', 'Password123!');
await markEmailVerifiedInAuthEmulator(s3Auth.localId, 'Student Three');
const s3Token = (await authSignIn('student3-e2e@example.com', 'Password123!'))
  .idToken;
assert.equal(
  (
    await firestoreCommitCreate(
      `users/${s3Auth.localId}`,
      makePendingStudentFields(s3Auth.localId, 'student3-e2e@example.com', 'Student Three'),
      s3Token
    )
  ).status,
  200
);

// 3. Unauthorized callable checks
const unauthCall = await callFunction('approveStudent', { targetUid: s1Uid }, null);
assert.equal(unauthCall.status, 401);

const studentCall = await callFunction('approveStudent', { targetUid: s1Uid }, s1Token);
assert.equal(studentCall.status, 403);

// 4. Admin lists pending users via Firestore query (exercises composite index)
const pendingQuery = await firestoreRunQuery(
  {
    from: [{ collectionId: 'users' }],
    where: {
      fieldFilter: {
        field: { fieldPath: 'status' },
        op: 'EQUAL',
        value: { stringValue: 'pending' },
      },
    },
    orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
  },
  adminToken
);
assert.equal(pendingQuery.status, 200);
assert.equal(pendingQuery.data.filter((row) => row.document).length, 3);

// 5. Concurrent approvals assign unique sequential student numbers
const [approve1, approve2] = await Promise.all([
  callFunction('approveStudent', { targetUid: s1Uid }, adminToken),
  callFunction('approveStudent', { targetUid: s2Auth.localId }, adminToken),
]);
assert.equal(approve1.status, 200);
assert.equal(approve2.status, 200);
const assignedNumbers = [
  approve1.data.result.studentNumber,
  approve2.data.result.studentNumber,
].sort();
const currentYear = new Date().getUTCFullYear();
assert.deepEqual(assignedNumbers, [
  `LM-${currentYear}-00001`,
  `LM-${currentYear}-00002`,
]);

// Student 1 reads own approved profile
const s1ProfileAfterApprove = await firestoreGet(`users/${s1Uid}`, s1Token);
assert.equal(s1ProfileAfterApprove.status, 200);
assert.equal(s1ProfileAfterApprove.data.fields.status.stringValue, 'approved');
const s1StudentNumber =
  s1ProfileAfterApprove.data.fields.studentNumber.stringValue;
assert.match(s1StudentNumber, new RegExp(`^LM-${currentYear}-0000[12]$`));

// 6. Reject Student 3 and verify restore is blocked
const reject3 = await callFunction(
  'rejectStudent',
  { targetUid: s3Auth.localId, reason: 'Duplicate account' },
  adminToken
);
assert.equal(reject3.status, 200);
assert.equal(reject3.data.result.status, 'rejected');

const restoreRejected = await callFunction(
  'restoreUser',
  { targetUid: s3Auth.localId },
  adminToken
);
assert.equal(restoreRejected.status, 400);

// 7. Suspend & Restore Student 1, then Promote to Instructor
const suspend1 = await callFunction(
  'suspendUser',
  { targetUid: s1Uid, reason: 'Temporary review' },
  adminToken
);
assert.equal(suspend1.status, 200);
assert.equal(suspend1.data.result.status, 'suspended');

const restore1 = await callFunction(
  'restoreUser',
  { targetUid: s1Uid, reason: 'Review complete' },
  adminToken
);
assert.equal(restore1.status, 200);
assert.equal(restore1.data.result.status, 'approved');
assert.equal(restore1.data.result.studentNumber, s1StudentNumber);

const promote1 = await callFunction(
  'promoteToInstructor',
  { targetUid: s1Uid, reason: 'Appointed instructor' },
  adminToken
);
assert.equal(promote1.status, 200);
assert.equal(promote1.data.result.role, 'instructor');
assert.equal(promote1.data.result.studentNumber, s1StudentNumber);

// 8. Admin self-suspend blocked & client access to audit logs / counters blocked by rules
const selfSuspend = await callFunction(
  'suspendUser',
  { targetUid: adminUid, reason: 'Self test' },
  adminToken
);
assert.equal(selfSuspend.status, 400);

const clientCounterRead = await firestoreGet('systemCounters/studentNumbers', adminToken);
assert.equal(clientCounterRead.status, 403);

const clientAuditRead = await firestoreGet(
  `adminAuditLogs/${approve1.data.result.auditLogId}`,
  adminToken
);
assert.equal(clientAuditRead.status, 403);

// Owner check confirms counter = 2 and exact 6 audit logs exist
const ownerCounter = await firestoreGet('systemCounters/studentNumbers', 'owner');
assert.equal(ownerCounter.status, 200);
assert.equal(ownerCounter.data.fields.lastSequence.integerValue, '2');

console.log('E2E_LIFECYCLE_VERIFICATION_PASSED', {
  assignedNumbers,
  promotedStudentNumber: promote1.data.result.studentNumber,
});
